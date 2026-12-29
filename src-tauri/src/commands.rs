use crate::dto::*;
use crate::state::{AppState, Watching};
use std::path::{Path, PathBuf};
use tauri::State;
use zrename_core::execute::{execute, ConflictPolicy, ExecuteOptions, Move};
use zrename_core::journal::{self, Journal, UndoOptions};
use zrename_core::model::{FileEntry, FsProfile, RuleSpec, Scope};
use zrename_core::plan::{self, build_plan, PlanOptions};
use zrename_core::presets::{self, Preset};
use zrename_core::scan::{check_options, scan, scan_with_progress, FilterProblem, ScanOptions};
use zrename_core::{dupes, export, pattern, rules};

type Res<T> = Result<T, String>;

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn progress_to(app: &tauri::AppHandle) -> impl FnMut(usize) + '_ {
    use tauri::Emitter;
    let mut last = std::time::Instant::now();
    move |n| {
        if last.elapsed() >= std::time::Duration::from_millis(150) {
            last = std::time::Instant::now();
            let _ = app.emit("zrename://scan-progress", n);
        }
    }
}

#[tauri::command]
pub fn startup_args() -> StartupArgs {
    parse_args(std::env::args().skip(1).collect(), &started_in())
}

fn started_in() -> PathBuf {
    let var = |name| std::env::var_os(name).map(PathBuf::from);
    let inside_appimage = match (std::env::current_exe(), var("APPDIR")) {
        (Ok(exe), Some(dir)) => exe.starts_with(dir),
        _ => false,
    };
    inside_appimage
        .then(|| var("OWD"))
        .flatten()
        .or_else(|| std::env::current_dir().ok())
        .unwrap_or_default()
}

pub fn parse_args(args: Vec<String>, started_in: &Path) -> StartupArgs {
    let mut out = StartupArgs::default();
    let mut it = args.into_iter();
    while let Some(a) = it.next() {
        match a.as_str() {
            "--preset" | "-p" => out.preset = it.next(),
            _ if a.starts_with("--preset=") => {
                out.preset = Some(a["--preset=".len()..].to_string())
            }
            _ if a.starts_with('-') => {}
            _ => {
                let path = started_in.join(&a);
                if path.exists() {
                    let path = std::path::absolute(&path).unwrap_or(path);
                    out.paths.push(path.to_string_lossy().into_owned());
                }
            }
        }
    }
    out
}

#[tauri::command(async)]
pub fn capabilities(state: State<AppState>) -> Res<Capabilities> {
    Ok(Capabilities {
        ffprobe: state.meta.has_ffprobe(),
        preset_dir: presets::default_dir()
            .map_err(err)?
            .to_string_lossy()
            .into_owned(),
        journal_dir: journal::default_dir()
            .map_err(err)?
            .to_string_lossy()
            .into_owned(),
        version: env!("CARGO_PKG_VERSION").to_string(),
    })
}

#[tauri::command(async)]
pub fn scan_paths(
    app: tauri::AppHandle,
    state: State<AppState>,
    paths: Vec<String>,
    options: ScanOptions,
) -> Res<ScanResult> {
    let roots: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
    let entries = scan_with_progress(&roots, &options, &mut progress_to(&app)).map_err(err)?;

    let probe = roots.first().cloned().unwrap_or_default();
    let profile = zrename_core::fsinfo::detect_profile(&probe);

    let files = entries.iter().filter(|e| !e.is_dir).count();
    let result = ScanResult {
        total: entries.len(),
        files,
        folders: entries.len() - files,
        roots: paths,
        fs_name: profile.name.clone(),
        case_insensitive: profile.case_insensitive,
        max_path: profile.max_path,
        needs_sanitising: !profile.reserved_stems.is_empty(),
    };

    let mut s = state.session.lock().map_err(err)?;
    s.roots = roots;
    s.entries = entries;
    s.scan_opts = options;
    s.plan_opts = Some(PlanOptions {
        profile,
        ..s.options()
    });
    s.plan = None;
    s.excluded.clear();
    s.invalidate_view();
    Ok(result)
}

#[tauri::command(async)]
pub fn set_rules(state: State<AppState>, rules: Vec<RuleSpec>) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    s.rules = rules;
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn set_conflict_policy(state: State<AppState>, policy: ConflictPolicy) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    let mut opts = s.options();
    opts.conflict = policy;
    s.plan_opts = Some(opts);
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn set_placeholder(state: State<AppState>, placeholder: String) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    let mut opts = s.options();
    opts.placeholder = placeholder;
    s.plan_opts = Some(opts);
    replan(&mut s, &state.meta)
}

fn replan(
    s: &mut crate::state::Session,
    meta: &zrename_core::metadata::LazyMetadata,
) -> Res<SummaryDto> {
    let (usable, problems) = rules::compile_usable(&s.rules);
    s.problems = problems;
    if s.entries.is_empty() {
        s.plan = None;
        s.invalidate_view();
        return Ok(SummaryDto::empty());
    }
    let opts = s.options();

    let mut rows = plan::compute_compiled(&s.entries, &usable, meta, &opts).map_err(err)?;
    for row in rows.iter_mut() {
        if s.excluded.contains(&row.index) {
            row.status = zrename_core::RowStatus::Skipped {
                reason: "unticked".into(),
            };
        }
    }

    let existing = plan::gather_existing(&rows, &opts.profile);
    let plan = plan::finish_plan(rows, &existing, &opts);

    let dto = SummaryDto::of(&plan, &s.problems);
    s.plan = Some(plan);
    s.invalidate_view();
    Ok(dto)
}

#[tauri::command(async)]
pub fn set_row_excluded(state: State<AppState>, index: usize, excluded: bool) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    if excluded {
        s.excluded.insert(index);
    } else {
        s.excluded.remove(&index);
    }
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn exclude_rows(
    state: State<AppState>,
    indices: Vec<usize>,
    excluded: bool,
) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    for i in indices {
        if excluded {
            s.excluded.insert(i);
        } else {
            s.excluded.remove(&i);
        }
    }
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn clear_exclusions(state: State<AppState>) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    s.excluded.clear();
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn set_missing_token(
    state: State<AppState>,
    policy: zrename_core::MissingToken,
) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    let mut opts = s.options();
    opts.on_missing_token = policy;
    s.plan_opts = Some(opts);
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn set_long_paths(state: State<AppState>, enabled: bool) -> Res<SummaryDto> {
    let mut s = state.session.lock().map_err(err)?;
    let mut opts = s.options();
    opts.long_paths_enabled = enabled;
    s.plan_opts = Some(opts);
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn get_rows(state: State<AppState>, query: RowQuery) -> Res<RowPage> {
    let mut s = state.session.lock().map_err(err)?;
    let view: Vec<usize> = s.view(&query).to_vec();
    let total = view.len();
    let excluded = s.excluded.clone();

    let Some(plan) = &s.plan else {
        return Ok(RowPage {
            rows: Vec::new(),
            total: 0,
        });
    };

    let end = (query.offset + query.limit).min(total);
    let rows = if query.offset >= total {
        Vec::new()
    } else {
        view[query.offset..end]
            .iter()
            .map(|&i| {
                let row = &plan.rows[i];
                RowDto::of(row, excluded.contains(&row.index))
            })
            .collect()
    };
    Ok(RowPage { rows, total })
}

fn refuse_broken_rules(problems: &[rules::RuleProblem]) -> Res<()> {
    match problems.first() {
        Some(p) => Err(format!("one of the rules is not valid: {}", p.message)),
        None => Ok(()),
    }
}

#[tauri::command(async)]
pub fn rescan(app: tauri::AppHandle, state: State<AppState>) -> Res<SummaryDto> {
    let (roots, opts) = {
        let s = state.session.lock().map_err(err)?;
        (s.roots.clone(), s.scan_opts.clone())
    };
    if roots.is_empty() {
        return Ok(SummaryDto::empty());
    }
    let entries = scan_with_progress(&roots, &opts, &mut progress_to(&app)).map_err(err)?;
    let mut s = state.session.lock().map_err(err)?;
    if s.roots == roots {
        s.set_entries(entries);
    }
    state.meta.clear();
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn check_filter(options: ScanOptions) -> Option<FilterProblem> {
    check_options(&options)
}

#[tauri::command(async)]
pub fn set_scan_options(
    app: tauri::AppHandle,
    state: State<AppState>,
    options: ScanOptions,
) -> Res<SummaryDto> {
    if let Some(problem) = check_options(&options) {
        return Err(problem.message);
    }
    let roots = {
        let mut s = state.session.lock().map_err(err)?;
        s.scan_opts = options.clone();
        s.roots.clone()
    };
    if roots.is_empty() {
        return Ok(SummaryDto::empty());
    }
    let entries = scan_with_progress(&roots, &options, &mut progress_to(&app)).map_err(err)?;
    let mut s = state.session.lock().map_err(err)?;
    if s.roots == roots && s.scan_opts == options {
        s.set_entries(entries);
    }
    replan(&mut s, &state.meta)
}

#[tauri::command(async)]
pub fn close_folder(state: State<AppState>) -> Res<SummaryDto> {
    *state.watch.lock().map_err(err)? = None;
    let mut s = state.session.lock().map_err(err)?;
    s.roots.clear();
    s.entries.clear();
    s.excluded.clear();
    s.plan = None;
    s.invalidate_view();
    state.meta.clear();
    Ok(SummaryDto::empty())
}

#[tauri::command]
pub async fn apply(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    preset: Option<String>,
    paranoid: bool,
) -> Res<ApplyResult> {
    let (rows, profile, roots, conflict) = {
        let s = state.session.lock().map_err(err)?;
        let Some(plan) = &s.plan else {
            return Err("nothing to apply".into());
        };
        refuse_broken_rules(&s.problems)?;
        if !plan.summary.can_apply() {
            return Err(format!(
                "{} row(s) still need attention",
                plan.summary.blocking()
            ));
        }
        (
            plan.rows.clone(),
            plan.profile.clone(),
            s.roots.clone(),
            s.options().conflict,
        )
    };

    let journal_dir = journal::default_dir().map_err(err)?;
    let moves_a_root = rows
        .iter()
        .any(|r| r.is_dir && r.status.is_actionable() && roots.contains(&r.from));
    let watching = pause_watch(&state, moves_a_root)?;
    let outcome = tauri::async_runtime::spawn_blocking(move || {
        execute(
            &rows,
            &profile,
            &roots,
            preset,
            &ExecuteOptions {
                conflict,
                paranoid,
                dry_run: false,
                journal_dir: Some(&journal_dir),
            },
        )
    })
    .await
    .map_err(err)
    .and_then(|done| done.map_err(err));

    let roots = follow(
        &state,
        outcome.as_ref().map(|r| &r.moves[..]).unwrap_or(&[]),
    )?;
    resume_watch(&app, &state, watching);
    Ok(ApplyResult::of(&outcome?, roots))
}

fn follow(state: &AppState, moves: &[Move]) -> Res<Vec<String>> {
    let mut s = state.session.lock().map_err(err)?;
    s.follow(moves);
    Ok(s.root_names())
}

fn pause_watch(state: &AppState, wanted: bool) -> Res<Option<Watching>> {
    if !wanted {
        return Ok(None);
    }
    Ok(state.watch.lock().map_err(err)?.take())
}

fn resume_watch(app: &tauri::AppHandle, state: &AppState, paused: Option<Watching>) {
    use tauri::Emitter;
    let Some(paused) = paused else { return };
    let preset = paused.preset.clone();
    drop(paused);
    if let Err(message) = start_watch(app, state, preset) {
        let _ = app.emit("zrename://watch-stopped", message);
    }
}

#[tauri::command(async)]
pub fn list_history() -> Res<Vec<HistoryEntry>> {
    let dir = journal::default_dir().map_err(err)?;
    Ok(journal::list(&dir)
        .map_err(err)?
        .into_iter()
        .map(|s| HistoryEntry {
            id: s.id,
            created: s.created,
            count: s.count,
            preset: s.preset,
            roots: s
                .roots
                .iter()
                .map(|p| p.to_string_lossy().into_owned())
                .collect(),
        })
        .collect())
}

#[tauri::command(async)]
pub fn clear_history() -> Res<usize> {
    let dir = journal::default_dir().map_err(err)?;
    journal::prune(&dir, 0).map_err(err)
}

#[tauri::command]
pub async fn undo_batch(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    id: Option<String>,
    force: bool,
) -> Res<UndoResult> {
    let dir = journal::default_dir().map_err(err)?;
    let all = journal::list(&dir).map_err(err)?;
    let chosen = match &id {
        Some(want) => all.iter().find(|s| &s.id == want),
        None => all.first(),
    };
    let Some(chosen) = chosen else {
        return Err("no batch to undo".into());
    };

    let path = chosen.path.clone();
    let watching = pause_watch(&state, true)?;
    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let j = Journal::load(&path)?;
        let r = journal::undo(
            &j,
            &UndoOptions {
                force,
                dry_run: false,
            },
        );
        Ok::<_, zrename_core::CoreError>((r, j.entries.len()))
    })
    .await
    .map_err(err)
    .and_then(|done| done.map_err(err));

    let roots = follow(
        &state,
        outcome.as_ref().map(|(r, _)| &r.moves[..]).unwrap_or(&[]),
    )?;
    resume_watch(&app, &state, watching);
    let (report, total) = outcome?;

    Ok(UndoResult {
        roots,
        reverted: report.reverted,
        total,
        skipped: report
            .skipped
            .iter()
            .map(|s| SkipDto {
                name: s
                    .entry
                    .to
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default(),
                kind: format!("{:?}", s.kind).to_lowercase(),
                detail: s.detail.clone(),
            })
            .collect(),
        failed: report
            .failed
            .iter()
            .map(|(p, w)| [p.to_string_lossy().into_owned(), w.clone()])
            .collect(),
        clean: report.is_clean(),
    })
}

#[tauri::command(async)]
pub fn list_presets() -> Res<Vec<Preset>> {
    let dir = presets::default_dir().map_err(err)?;
    if presets::list(&dir).is_empty() {
        let _ = presets::install_starters(&dir);
    }
    Ok(presets::list(&dir))
}

#[tauri::command(async)]
pub fn save_preset(preset: Preset) -> Res<String> {
    let dir = presets::default_dir().map_err(err)?;
    Ok(preset
        .save(&dir)
        .map_err(err)?
        .to_string_lossy()
        .into_owned())
}

#[tauri::command(async)]
pub fn delete_preset(name: String) -> Res<()> {
    let dir = presets::default_dir().map_err(err)?;
    let path = dir.join(format!("{}.toml", presets::slug(&name)));
    std::fs::remove_file(&path).map_err(err)
}

#[tauri::command(async)]
pub fn import_preset(path: String) -> Res<Preset> {
    let dir = presets::default_dir().map_err(err)?;
    Preset::load(Path::new(&path))
        .and_then(|p| p.add_to(&dir))
        .map_err(err)
}

#[tauri::command(async)]
pub fn read_rules(path: String) -> Res<RulesFile> {
    let preset = Preset::load_rules(Path::new(&path)).map_err(err)?;
    let (_, problems) = rules::compile_usable(&preset.rules);
    Ok(RulesFile {
        name: preset.name,
        rules: preset.rules,
        problems,
    })
}

#[tauri::command(async)]
pub fn export_rules(preset: Preset, format: String, path: String) -> Res<String> {
    let text = match format.as_str() {
        "json" => preset.to_json(),
        _ => preset.to_toml(),
    }
    .map_err(err)?;
    write_chosen(&path, &format, &text)
}

fn write_chosen(path: &str, extension: &str, contents: &str) -> Res<String> {
    let mut target = PathBuf::from(path);
    if target.extension().is_none() {
        target.set_extension(extension);
        if target.exists() {
            return Err(format!(
                "{} already exists. Choose that file to replace it, or use another name.",
                target.display()
            ));
        }
    }
    std::fs::write(&target, contents).map_err(|e| format!("{}: {e}", target.display()))?;
    Ok(target.to_string_lossy().into_owned())
}

#[tauri::command(async)]
pub fn regex_test(
    pattern: String,
    sample: String,
    replacement: String,
    case_sensitive: bool,
    all: bool,
    scope: Scope,
    is_dir: bool,
) -> Res<RegexTest> {
    let re = match pattern::compile_case(&pattern, case_sensitive) {
        Ok(re) => re,
        Err(e) => {
            return Ok(RegexTest {
                valid: false,
                error: Some(e.reason()),
                matched: false,
                groups: Vec::new(),
                preview: None,
            })
        }
    };

    let (stem, ext) = if is_dir {
        (sample.clone(), None)
    } else {
        FileEntry::split_name(&sample)
    };
    let ext = ext.unwrap_or_default();
    let rewrite = |text: &str, wanted: bool| {
        if !wanted {
            return text.to_string();
        }
        pattern::replace(&re, text, &replacement, all)
            .map(|out| out.into_owned())
            .unwrap_or_else(|_| text.to_string())
    };

    let whole = scope.as_one();
    let (preview, parts) = if whole {
        (rewrite(&sample, true), vec![sample.as_str()])
    } else {
        let has_ext = scope.ext && !ext.is_empty();
        let new_ext = rewrite(&ext, has_ext);
        let preview = FileEntry::join_name(&rewrite(&stem, scope.stem), Some(&new_ext));
        let mut parts = Vec::new();
        if scope.stem {
            parts.push(stem.as_str());
        }
        if has_ext {
            parts.push(ext.as_str());
        }
        (preview, parts)
    };

    let caps = parts
        .iter()
        .find_map(|part| re.captures(part).ok().flatten());
    let groups = caps
        .as_ref()
        .map(|c| {
            c.iter()
                .skip(1)
                .map(|m| m.map(|m| m.as_str().to_string()).unwrap_or_default())
                .collect()
        })
        .unwrap_or_default();

    Ok(RegexTest {
        valid: true,
        error: None,
        matched: caps.is_some(),
        groups,
        preview: Some(preview),
    })
}

#[tauri::command(async)]
pub fn export_plan(state: State<AppState>, format: String) -> Res<String> {
    let s = state.session.lock().map_err(err)?;
    render_plan(&s, &format)
}

#[tauri::command(async)]
pub fn save_plan(state: State<AppState>, format: String, path: String) -> Res<String> {
    let contents = {
        let s = state.session.lock().map_err(err)?;
        render_plan(&s, &format)?
    };
    let extension = if format == "csv" { "csv" } else { "md" };
    write_chosen(&path, extension, &contents)
}

fn render_plan(s: &crate::state::Session, format: &str) -> Res<String> {
    let Some(plan) = &s.plan else {
        return Err("nothing planned yet".into());
    };
    refuse_broken_rules(&s.problems)?;
    match format {
        "csv" => export::to_csv(plan).map_err(err),
        "markdown" | "md" => Ok(export::to_markdown(plan)),
        other => Err(format!("unknown export format `{other}`")),
    }
}

#[tauri::command(async)]
pub fn find_dupes(state: State<AppState>) -> Res<Vec<DupeGroupDto>> {
    let s = state.session.lock().map_err(err)?;
    Ok(dupes::find_duplicates(&s.entries)
        .into_iter()
        .map(|g| DupeGroupDto {
            hash: g.hash[..12.min(g.hash.len())].to_string(),
            size: g.size,
            names: g
                .members
                .iter()
                .map(|&i| s.entries[i].file_name())
                .collect(),
            paths: g
                .members
                .iter()
                .map(|&i| s.entries[i].path.to_string_lossy().into_owned())
                .collect(),
            indices: g.members.clone(),
        })
        .collect())
}

#[tauri::command(async)]
pub fn detect_fs(path: String) -> Res<FsProfile> {
    Ok(zrename_core::fsinfo::detect_profile(std::path::Path::new(
        &path,
    )))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(v: &[&str]) -> StartupArgs {
        parse_args(v.iter().map(|s| s.to_string()).collect(), Path::new("/"))
    }

    fn try_regex(pattern: &str, sample: &str, with: &str, case_sensitive: bool) -> RegexTest {
        regex_test(
            pattern.into(),
            sample.into(),
            with.into(),
            case_sensitive,
            true,
            Scope::default(),
            false,
        )
        .unwrap()
    }

    fn session_with(rules: Vec<RuleSpec>) -> crate::state::Session {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("a b.txt"), "x").unwrap();
        let mut s = crate::state::Session::default();
        s.entries = scan(&[dir.path().to_path_buf()], &ScanOptions::default()).unwrap();
        s.rules = rules;
        s
    }

    fn replace(find: &str, with: &str, regex: bool) -> RuleSpec {
        RuleSpec::new(zrename_core::RuleKind::Replace {
            find: find.into(),
            with: with.into(),
            regex,
            case_sensitive: false,
            all: true,
        })
    }

    #[test]
    fn a_half_typed_regex_is_reported_and_blocks_apply_without_failing() {
        let meta = zrename_core::metadata::LazyMetadata::new();
        let mut s = session_with(vec![replace(" ", "_", false), replace("(\\d", "x", true)]);

        let dto = replan(&mut s, &meta).unwrap();
        assert_eq!(dto.rule_problems.len(), 1);
        assert_eq!(dto.rule_problems[0].id, s.rules[1].id);
        assert_eq!(dto.rule_problems[0].message, "unclosed group");
        assert_eq!(dto.changed, 1, "the other rule still shows its result");
        assert!(!dto.can_apply);
        assert!(render_plan(&s, "csv").is_err());

        s.rules[1] = replace("(\\d)", "x", true);
        let dto = replan(&mut s, &meta).unwrap();
        assert!(dto.rule_problems.is_empty());
        assert!(dto.can_apply);
        assert!(render_plan(&s, "csv").unwrap().contains("a_b.txt"));
        assert!(render_plan(&s, "markdown")
            .unwrap()
            .starts_with("# ZRename plan"));
    }

    #[test]
    fn a_saved_file_gets_the_extension_when_none_was_typed() {
        let dir = tempfile::tempdir().unwrap();
        let bare = dir.path().join("plan").to_string_lossy().into_owned();

        let written = write_chosen(&bare, "md", "one").unwrap();
        assert_eq!(written, format!("{bare}.md"));
        assert_eq!(std::fs::read_to_string(&written).unwrap(), "one");

        let refused = write_chosen(&bare, "md", "two").unwrap_err();
        assert!(refused.contains("already exists"));
        assert_eq!(std::fs::read_to_string(&written).unwrap(), "one");

        assert_eq!(write_chosen(&written, "md", "three").unwrap(), written);
        assert_eq!(std::fs::read_to_string(&written).unwrap(), "three");
    }

    #[test]
    fn exported_rules_can_be_read_back_with_what_still_needs_fixing() {
        let dir = tempfile::tempdir().unwrap();
        let preset = Preset::new(
            "Mine",
            vec![replace("a", "b", false), replace("(\\d", "x", true)],
        );
        for format in ["toml", "json"] {
            let bare = dir.path().join(format!("mine-{format}"));
            let bare = bare.to_string_lossy().into_owned();
            let written = export_rules(preset.clone(), format.into(), bare.clone()).unwrap();
            assert_eq!(written, format!("{bare}.{format}"));

            let back = read_rules(written).unwrap();
            assert_eq!(back.name, "Mine");
            assert_eq!(back.rules.len(), 2);
            assert_eq!(back.rules[0].kind, preset.rules[0].kind);
            assert_eq!(back.problems.len(), 1);
            assert_eq!(back.problems[0].id, back.rules[1].id);
            assert_eq!(back.problems[0].message, "unclosed group");
        }
        assert!(read_rules(dir.path().to_string_lossy().into_owned()).is_err());
    }

    #[test]
    fn a_relative_path_is_read_from_where_the_app_was_started() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::create_dir(dir.path().join("photos")).unwrap();
        let a = parse_args(vec!["./photos".into(), "nowhere".into()], dir.path());
        assert_eq!(
            a.paths,
            vec![dir.path().join("photos").to_string_lossy().into_owned()]
        );
    }

    #[test]
    fn the_tester_sees_the_same_part_of_the_name_as_the_rule() {
        let r = try_regex("(\\d+)$", "IMG_4821.JPG", "x", true);
        assert!(
            r.matched,
            "the extension is not part of the name by default"
        );
        assert_eq!(r.preview.unwrap(), "IMG_x.JPG");

        let run = |pattern: &str, all, scope| {
            regex_test(
                pattern.into(),
                "a_a.txt".into(),
                "b".into(),
                true,
                all,
                scope,
                false,
            )
            .unwrap()
        };
        assert_eq!(run("a", false, Scope::STEM).preview.unwrap(), "b_a.txt");
        assert_eq!(run("a", true, Scope::STEM).preview.unwrap(), "b_b.txt");
        assert_eq!(run("^txt$", true, Scope::EXT).preview.unwrap(), "a_a.b");
        assert!(!run("^txt$", true, Scope::STEM).matched);
        assert_eq!(run("a.t", true, Scope::BOTH).preview.unwrap(), "a_a.txt");
        assert_eq!(run("a.t", true, Scope::WHOLE).preview.unwrap(), "a_bxt");
        assert!(run("_a\\.t", true, Scope::WHOLE).matched);
        assert!(!run("_a\\.t", true, Scope::BOTH).matched);
    }

    #[test]
    fn the_tester_accepts_lookarounds_and_backreferences() {
        let r = try_regex("(?<=IMG_)\\d+(?!\\d)", "IMG_4821.JPG", "x", true);
        assert!(r.valid, "{:?}", r.error);
        assert!(r.matched);
        assert_eq!(r.preview.unwrap(), "IMG_x.JPG");

        let r = try_regex("(\\d)\\1", "a_1123", "<$1>", true);
        assert!(r.valid);
        assert_eq!(r.groups, vec!["1".to_string()]);
        assert_eq!(r.preview.unwrap(), "a_<1>23");

        let r = try_regex("x(?=", "a", "", true);
        assert_eq!(r.error.as_deref(), Some("unclosed group"));
    }

    #[test]
    fn startup_arguments_split_into_paths_and_a_preset() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().to_string_lossy().into_owned();

        let a = args(&[&path, "--preset", "Photos"]);
        assert_eq!(a.paths, vec![path.clone()]);
        assert_eq!(a.preset.as_deref(), Some("Photos"));

        let a = args(&["--preset=Photos", &path]);
        assert_eq!(a.preset.as_deref(), Some("Photos"));
        assert_eq!(a.paths, vec![path.clone()]);
    }

    #[test]
    fn paths_that_do_not_exist_are_dropped() {
        let a = args(&["/definitely/not/here", "--verbose"]);
        assert!(a.paths.is_empty());
        assert!(a.preset.is_none());
    }

    #[test]
    fn no_arguments_opens_empty() {
        let a = args(&[]);
        assert!(a.paths.is_empty());
        assert!(a.preset.is_none());
    }

    #[test]
    fn a_preset_flag_with_no_value_is_not_a_path() {
        let a = args(&["--preset"]);
        assert!(a.preset.is_none());
        assert!(a.paths.is_empty());
    }

    #[test]
    fn a_valid_pattern_reports_its_capture_groups() {
        let r = try_regex("^IMG_(\\d+)", "IMG_4821.JPG", "shot-$1", true);
        assert!(r.valid);
        assert!(r.matched);
        assert_eq!(r.groups, vec!["4821".to_string()]);
        assert_eq!(r.preview.unwrap(), "shot-4821.JPG");
    }

    #[test]
    fn an_invalid_pattern_reports_one_readable_line() {
        let r = try_regex("(unclosed", "x", "", true);
        assert!(!r.valid);
        let e = r.error.unwrap();
        assert_eq!(e, "unclosed group");
        assert!(!e.contains('\n'), "the editor has one line of room: {e}");
    }

    #[test]
    fn case_sensitivity_is_honoured() {
        let sensitive = try_regex("img", "IMG_1", "", true);
        assert!(!sensitive.matched);
        let insensitive = try_regex("img", "IMG_1", "", false);
        assert!(insensitive.matched);
    }

    #[test]
    fn a_pattern_that_does_not_match_is_still_valid() {
        let r = try_regex("^nope", "IMG_1", "x", true);
        assert!(r.valid);
        assert!(!r.matched);
        assert!(r.groups.is_empty());
        assert_eq!(r.preview.unwrap(), "IMG_1");
    }
}

#[tauri::command(async)]
pub fn watch_start(
    app: tauri::AppHandle,
    state: State<AppState>,
    preset: Option<String>,
) -> Res<()> {
    start_watch(&app, &state, preset)
}

fn start_watch(app: &tauri::AppHandle, state: &AppState, preset: Option<String>) -> Res<()> {
    use tauri::{Emitter, Manager};

    let (roots, recursive) = {
        let s = state.session.lock().map_err(err)?;
        if s.roots.is_empty() {
            return Err("load a folder first".into());
        }
        (s.roots.clone(), s.scan_opts.recursive)
    };

    let handle = app.clone();
    let kept = preset.clone();
    let watch = zrename_core::watch::watch(
        &roots,
        recursive,
        zrename_core::watch::DEFAULT_SETTLE,
        move |paths| {
            let state = handle.state::<AppState>();
            match apply_to_arrivals(&state, &paths, preset.clone()) {
                Ok(Some(report)) => {
                    let _ = handle.emit("zrename://watch-applied", report);
                }
                Ok(None) => {}
                Err(message) => {
                    let _ = handle.emit("zrename://watch-error", message);
                }
            }
        },
    )
    .map_err(err)?;

    *state.watch.lock().map_err(err)? = Some(Watching {
        _watch: watch,
        preset: kept,
    });
    Ok(())
}

#[tauri::command(async)]
pub fn watch_stop(state: State<AppState>) -> Res<()> {
    *state.watch.lock().map_err(err)? = None;
    Ok(())
}

#[tauri::command(async)]
pub fn watch_status(state: State<AppState>) -> Res<bool> {
    Ok(state.watch.lock().map_err(err)?.is_some())
}

fn apply_to_arrivals(
    state: &AppState,
    paths: &[PathBuf],
    preset: Option<String>,
) -> Result<Option<ApplyResult>, String> {
    let (rules, opts) = {
        let s = state.session.lock().map_err(err)?;
        if s.rules.is_empty() {
            return Ok(None);
        }
        (s.rules.clone(), s.options())
    };

    let entries = scan(paths, &ScanOptions::default()).map_err(err)?;
    if entries.is_empty() {
        return Ok(None);
    }

    let plan = build_plan(&entries, &rules, &state.meta, &opts)
        .map_err(|e| format!("one of the rules is not valid: {}", e.reason()))?;
    if !plan.summary.can_apply() {
        return Err(format!(
            "{} new file(s) were left alone: {}",
            entries.len(),
            zrename_core::export::summary_line(&plan)
        ));
    }

    let journal_dir = journal::default_dir().map_err(err)?;
    let report = execute(
        &plan.rows,
        &plan.profile,
        paths,
        preset,
        &ExecuteOptions {
            conflict: opts.conflict,
            paranoid: false,
            dry_run: false,
            journal_dir: Some(&journal_dir),
        },
    )
    .map_err(err)?;

    let roots = state.session.lock().map_err(err)?.root_names();
    Ok(Some(ApplyResult::of(&report, roots)))
}
