use crate::dto::RowQuery;
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use zrename_core::execute::{relocate, Move};
use zrename_core::metadata::LazyMetadata;
use zrename_core::model::{FileEntry, Plan, RuleSpec};
use zrename_core::plan::PlanOptions;
use zrename_core::rules::RuleProblem;
use zrename_core::scan::ScanOptions;

#[derive(Default)]
pub struct Session {
    pub roots: Vec<PathBuf>,
    pub entries: Vec<FileEntry>,
    pub scan_opts: ScanOptions,
    pub rules: Vec<RuleSpec>,
    pub plan: Option<Plan>,
    pub plan_opts: Option<PlanOptions>,

    pub excluded: HashSet<usize>,
    pub problems: Vec<RuleProblem>,

    view: Vec<usize>,
    view_key: String,
    view_valid: bool,
}

impl Session {
    pub fn invalidate_view(&mut self) {
        self.view_valid = false;
    }

    pub fn set_entries(&mut self, entries: Vec<FileEntry>) {
        let unticked: HashSet<PathBuf> = self
            .excluded
            .iter()
            .filter_map(|&i| self.entries.get(i))
            .map(|e| e.path.clone())
            .collect();
        self.excluded = entries
            .iter()
            .enumerate()
            .filter(|(_, e)| unticked.contains(&e.path))
            .map(|(i, _)| i)
            .collect();
        self.entries = entries;
    }

    pub fn follow(&mut self, moves: &[Move]) {
        for root in self.roots.iter_mut() {
            *root = relocate(root, moves);
        }
        let folders: Vec<Move> = moves.iter().filter(|m| m.is_dir).cloned().collect();
        if folders.is_empty() {
            return;
        }
        for &i in &self.excluded {
            if let Some(entry) = self.entries.get_mut(i) {
                entry.path = relocate(&entry.path, &folders);
            }
        }
    }

    pub fn root_names(&self) -> Vec<String> {
        self.roots
            .iter()
            .map(|p| p.to_string_lossy().into_owned())
            .collect()
    }

    pub fn options(&self) -> PlanOptions {
        self.plan_opts.clone().unwrap_or_default()
    }

    pub fn view(&mut self, q: &RowQuery) -> &[usize] {
        let key = q.view_key();
        if !self.view_valid || key != self.view_key {
            self.view = self.build_view(q);
            self.view_key = key;
            self.view_valid = true;
        }
        &self.view
    }

    fn build_view(&self, q: &RowQuery) -> Vec<usize> {
        let Some(plan) = &self.plan else {
            return Vec::new();
        };
        let needle = q.search.trim().to_lowercase();

        let mut idx: Vec<usize> = plan
            .rows
            .iter()
            .enumerate()
            .filter(|(_, r)| {
                if q.only_problems && !r.status.is_blocking() {
                    return false;
                }
                if q.hide_unchanged && matches!(r.status, zrename_core::model::RowStatus::Unchanged)
                {
                    return false;
                }
                if !needle.is_empty() {
                    let hit = r.from_name().to_lowercase().contains(&needle)
                        || r.to_name().to_lowercase().contains(&needle);
                    if !hit {
                        return false;
                    }
                }
                true
            })
            .map(|(i, _)| i)
            .collect();

        if q.collisions_first {
            idx.sort_by_key(|&i| {
                if plan.rows[i].status.is_blocking() {
                    0
                } else {
                    1
                }
            });
        }
        idx
    }
}

pub struct AppState {
    pub session: Mutex<Session>,
    pub meta: LazyMetadata,

    pub watch: Mutex<Option<Watching>>,
}

pub struct Watching {
    pub _watch: zrename_core::watch::Watch,
    pub preset: Option<String>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(Session::default()),
            meta: LazyMetadata::new(),
            watch: Mutex::new(None),
        }
    }
}

impl Default for AppState {
    fn default() -> Self {
        Self::new()
    }
}
