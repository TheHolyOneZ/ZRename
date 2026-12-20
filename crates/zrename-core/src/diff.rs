use crate::model::{DiffOp, DiffSpan};

const LCS_LIMIT: usize = 512;

pub fn diff(old: &str, new: &str) -> Vec<DiffSpan> {
    if old == new {
        return if old.is_empty() {
            Vec::new()
        } else {
            vec![span(DiffOp::Equal, old)]
        };
    }

    let a = tokens(old);
    let b = tokens(new);

    if a.len() > LCS_LIMIT || b.len() > LCS_LIMIT {
        let a: Vec<char> = old.chars().collect();
        let b: Vec<char> = new.chars().collect();
        return affix_diff(&a, &b);
    }
    merge_small_equals(coalesce(leftmost_ops(&a, &b)))
}

fn leftmost_ops<'a>(a: &[&'a str], b: &[&'a str]) -> Vec<(DiffOp, &'a str)> {
    let ra: Vec<&str> = a.iter().rev().copied().collect();
    let rb: Vec<&str> = b.iter().rev().copied().collect();
    let mut ops = lcs_ops(&ra, &rb);
    ops.reverse();
    ops
}

fn span(op: DiffOp, text: &str) -> DiffSpan {
    DiffSpan {
        op,
        text: text.to_string(),
    }
}

fn tokens(s: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let mut iter = s.char_indices().peekable();
    while let Some((start, c)) = iter.next() {
        let mut end = start + c.len_utf8();
        if c.is_ascii_digit() {
            while let Some(&(i, d)) = iter.peek() {
                if !d.is_ascii_digit() {
                    break;
                }
                end = i + d.len_utf8();
                iter.next();
            }
        }
        out.push(&s[start..end]);
    }
    out
}

fn lcs_ops<'a>(a: &[&'a str], b: &[&'a str]) -> Vec<(DiffOp, &'a str)> {
    let (n, m) = (a.len(), b.len());
    let mut table = vec![0u32; (n + 1) * (m + 1)];
    let at = |i: usize, j: usize| i * (m + 1) + j;

    for i in (0..n).rev() {
        for j in (0..m).rev() {
            table[at(i, j)] = if a[i] == b[j] {
                table[at(i + 1, j + 1)] + 1
            } else {
                table[at(i + 1, j)].max(table[at(i, j + 1)])
            };
        }
    }

    let mut ops = Vec::with_capacity(n + m);
    let (mut i, mut j) = (0usize, 0usize);
    while i < n && j < m {
        if a[i] == b[j] {
            ops.push((DiffOp::Equal, a[i]));
            i += 1;
            j += 1;
        } else if table[at(i + 1, j)] >= table[at(i, j + 1)] {
            ops.push((DiffOp::Delete, a[i]));
            i += 1;
        } else {
            ops.push((DiffOp::Insert, b[j]));
            j += 1;
        }
    }
    ops.extend(a[i..].iter().map(|&t| (DiffOp::Delete, t)));
    ops.extend(b[j..].iter().map(|&t| (DiffOp::Insert, t)));
    ops
}

fn coalesce(ops: Vec<(DiffOp, &str)>) -> Vec<DiffSpan> {
    let mut out: Vec<DiffSpan> = Vec::new();
    for (op, t) in ops {
        match out.last_mut() {
            Some(last) if last.op == op => last.text.push_str(t),
            _ => out.push(span(op, t)),
        }
    }
    out
}

enum Piece {
    Same(String),
    Change(String, String),
}

fn merge_small_equals(spans: Vec<DiffSpan>) -> Vec<DiffSpan> {
    let mut pieces: Vec<Piece> = Vec::new();
    for s in spans {
        match (s.op, pieces.last_mut()) {
            (DiffOp::Equal, _) => pieces.push(Piece::Same(s.text)),
            (DiffOp::Delete, Some(Piece::Change(del, _))) => del.push_str(&s.text),
            (DiffOp::Insert, Some(Piece::Change(_, ins))) => ins.push_str(&s.text),
            (DiffOp::Delete, _) => pieces.push(Piece::Change(s.text, String::new())),
            (DiffOp::Insert, _) => pieces.push(Piece::Change(String::new(), s.text)),
        }
    }

    let weight = |p: &Piece| match p {
        Piece::Change(del, ins) => del.chars().count().max(ins.chars().count()),
        Piece::Same(_) => 0,
    };

    let mut k = 1;
    while k + 1 < pieces.len() {
        let small = match &pieces[k] {
            Piece::Same(text) => {
                let n = text.chars().count();
                n <= weight(&pieces[k - 1]) && n <= weight(&pieces[k + 1])
            }
            Piece::Change(..) => false,
        };
        if !small {
            k += 1;
            continue;
        }
        let Piece::Change(next_del, next_ins) = pieces.remove(k + 1) else {
            unreachable!()
        };
        let Piece::Same(text) = pieces.remove(k) else {
            unreachable!()
        };
        if let Piece::Change(del, ins) = &mut pieces[k - 1] {
            del.push_str(&text);
            del.push_str(&next_del);
            ins.push_str(&text);
            ins.push_str(&next_ins);
        }
        k = k.saturating_sub(2).max(1);
    }

    let mut out = Vec::new();
    for p in pieces {
        match p {
            Piece::Same(text) => out.push(DiffSpan {
                op: DiffOp::Equal,
                text,
            }),
            Piece::Change(del, ins) => {
                if !del.is_empty() {
                    out.push(DiffSpan {
                        op: DiffOp::Delete,
                        text: del,
                    });
                }
                if !ins.is_empty() {
                    out.push(DiffSpan {
                        op: DiffOp::Insert,
                        text: ins,
                    });
                }
            }
        }
    }
    out
}

fn affix_diff(a: &[char], b: &[char]) -> Vec<DiffSpan> {
    let max = a.len().min(b.len());
    let mut suf = 0;
    while suf < max && a[a.len() - 1 - suf] == b[b.len() - 1 - suf] {
        suf += 1;
    }
    let mut pre = 0;
    while pre < max - suf && a[pre] == b[pre] {
        pre += 1;
    }

    let mut out = Vec::new();
    if pre > 0 {
        out.push(span(DiffOp::Equal, &a[..pre].iter().collect::<String>()));
    }
    let del: String = a[pre..a.len() - suf].iter().collect();
    let ins: String = b[pre..b.len() - suf].iter().collect();
    if !del.is_empty() {
        out.push(span(DiffOp::Delete, &del));
    }
    if !ins.is_empty() {
        out.push(span(DiffOp::Insert, &ins));
    }
    if suf > 0 {
        out.push(span(
            DiffOp::Equal,
            &a[a.len() - suf..].iter().collect::<String>(),
        ));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn render(spans: &[DiffSpan]) -> String {
        spans
            .iter()
            .map(|s| match s.op {
                DiffOp::Equal => s.text.clone(),
                DiffOp::Insert => format!("[+{}]", s.text),
                DiffOp::Delete => format!("[-{}]", s.text),
            })
            .collect()
    }

    #[test]
    fn identical_names_are_one_equal_span() {
        assert_eq!(diff("a.txt", "a.txt"), vec![span(DiffOp::Equal, "a.txt")]);
        assert!(diff("", "").is_empty());
    }

    #[test]
    fn an_extension_case_change_shows_only_the_changed_letters() {
        assert_eq!(
            render(&diff("photo.JPG", "photo.jpg")),
            "photo.[-JPG][+jpg]"
        );
    }

    #[test]
    fn a_prefix_replacement_reads_cleanly() {
        assert_eq!(render(&diff("IMG_4821", "shot_4821")), "[-IMG][+shot]_4821");
    }

    #[test]
    fn pure_insertion_and_pure_deletion() {
        assert_eq!(render(&diff("report", "report.pdf")), "report[+.pdf]");
        assert_eq!(render(&diff("report.pdf", "report")), "report[-.pdf]");
        assert_eq!(render(&diff("", "new")), "[+new]");
        assert_eq!(render(&diff("old", "")), "[-old]");
    }

    #[test]
    fn a_double_space_is_visible_in_the_diff() {
        assert_eq!(render(&diff("scan  03", "scan 03")), "scan[- ] 03");
    }

    #[test]
    fn the_spans_reconstruct_both_sides() {
        for (a, b) in [
            ("IMG_4821.JPG", "2026-08-14_01.jpg"),
            ("scan 03 (1).pdf", "scan-03.pdf"),
            ("\u{e4}\u{f6}\u{fc}.txt", "aou.txt"),
            ("a", "b"),
        ] {
            let spans = diff(a, b);
            let old: String = spans
                .iter()
                .filter(|s| s.op != DiffOp::Insert)
                .map(|s| s.text.as_str())
                .collect();
            let new: String = spans
                .iter()
                .filter(|s| s.op != DiffOp::Delete)
                .map(|s| s.text.as_str())
                .collect();
            assert_eq!(old, a, "delete+equal spans must rebuild the old name");
            assert_eq!(new, b, "insert+equal spans must rebuild the new name");
        }
    }

    #[test]
    fn very_long_names_fall_back_without_stalling() {
        let a = format!("{}middle{}", "x".repeat(600), "y".repeat(600));
        let b = format!("{}CENTER{}", "x".repeat(600), "y".repeat(600));
        let spans = diff(&a, &b);
        assert_eq!(
            render(&spans),
            format!("{}[-middle][+CENTER]{}", "x".repeat(600), "y".repeat(600))
        );
    }

    #[test]
    fn a_new_track_number_replaces_the_old_one_whole() {
        assert_eq!(
            render(&diff("31 Oboe Sonatina.flac", "03 Oboe Sonatina.flac")),
            "[-31][+03] Oboe Sonatina.flac"
        );
        assert_eq!(
            render(&diff("41 2 Pieces.flac", "13 2 Pieces.flac")),
            "[-41][+13] 2 Pieces.flac"
        );
        assert_eq!(render(&diff("Track 1", "Track 01")), "Track [-1][+01]");
        assert_eq!(
            render(&diff("2026-08-14 a", "2026-08-15 a")),
            "2026-08-[-14][+15] a"
        );
    }

    #[test]
    fn a_stray_shared_letter_does_not_split_a_replaced_word() {
        assert_eq!(
            render(&diff("holiday.jpg", "beach.jpg")),
            "[-holiday][+beach].jpg"
        );
        assert_eq!(
            render(&diff("my holiday photo", "My Holiday Photo")),
            "[-m][+M]y [-h][+H]oliday [-p][+P]hoto"
        );
    }

    #[test]
    fn digits_inside_other_scripts_still_rebuild_both_sides() {
        for (a, b) in [
            ("\u{4e09}12\u{56db}.txt", "\u{4e09}0012\u{56db}.txt"),
            ("v1.2.10", "v1.20.1"),
            ("a1b22c333", "333c22b1a"),
        ] {
            let spans = diff(a, b);
            let old: String = spans
                .iter()
                .filter(|s| s.op != DiffOp::Insert)
                .map(|s| s.text.as_str())
                .collect();
            let new: String = spans
                .iter()
                .filter(|s| s.op != DiffOp::Delete)
                .map(|s| s.text.as_str())
                .collect();
            assert_eq!(old, a);
            assert_eq!(new, b);
            assert!(spans.windows(2).all(|w| w[0].op != w[1].op));
        }
    }

    #[test]
    fn a_removal_that_could_sit_in_two_places_is_shown_at_the_first() {
        assert_eq!(render(&diff("test_e.txt", "test_e.t")), "test_e.[-tx]t");
        assert_eq!(
            render(&diff("Movie.2020.1080p.mkv", "Movie.2020.mkv")),
            "Movie.2020[-.1080p].mkv"
        );
        assert_eq!(render(&diff("a_copy_b", "a_b")), "a[-_copy]_b");
        assert_eq!(render(&diff("IMG_1.jpg", "IMG_x_1.jpg")), "IMG[+_x]_1.jpg");
    }

    #[test]
    fn long_names_also_show_an_ambiguous_removal_at_the_first_place() {
        let a = format!("{}txt", "x".repeat(600));
        let b = format!("{}t", "x".repeat(600));
        assert_eq!(render(&diff(&a, &b)), format!("{}[-xt]xt", "x".repeat(599)));
    }

    #[test]
    fn unicode_is_diffed_by_character_not_byte() {
        let spans = diff("caf\u{e9}.txt", "cafe.txt");
        let old: String = spans
            .iter()
            .filter(|s| s.op != DiffOp::Insert)
            .map(|s| s.text.as_str())
            .collect();
        assert_eq!(old, "caf\u{e9}.txt");
    }
}
