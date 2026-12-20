use crate::error::{regex_reason, CoreError, Result};
use std::borrow::Cow;

pub use fancy_regex::Regex;

const BACKTRACK_LIMIT: usize = 100_000;

pub fn compile(pattern: &str) -> Result<Regex> {
    fancy_regex::RegexBuilder::new(pattern)
        .backtrack_limit(BACKTRACK_LIMIT)
        .build()
        .map_err(|e| CoreError::Pattern(reason(pattern, &e)))
}

pub fn compile_case(pattern: &str, case_sensitive: bool) -> Result<Regex> {
    if case_sensitive {
        compile(pattern)
    } else {
        compile(&format!("(?i){pattern}"))
    }
}

pub fn replace<'t>(
    re: &Regex,
    text: &'t str,
    with: &str,
    all: bool,
) -> std::result::Result<Cow<'t, str>, String> {
    re.try_replacen(text, if all { 0 } else { 1 }, with)
        .map_err(|e| error_text(&e))
}

pub fn is_match(re: &Regex, text: &str) -> bool {
    re.is_match(text).unwrap_or(false)
}

fn reason(pattern: &str, e: &fancy_regex::Error) -> String {
    use fancy_regex::{CompileError, Error, ParseError};

    let only_here = match e {
        Error::CompileError(c) => !matches!(**c, CompileError::InnerError(_)),
        Error::ParseError(_, p) => matches!(
            p,
            ParseError::InvalidBackref
                | ParseError::InvalidGroupName
                | ParseError::InvalidGroupNameBackref(_)
        ),
        _ => true,
    };
    if !only_here {
        if let Err(plain) = regex::Regex::new(pattern) {
            let reason = regex_reason(&plain);
            if !reason.contains("not supported") {
                return reason;
            }
        }
    }
    match e {
        Error::ParseError(_, ParseError::UnclosedOpenParen) => "unclosed group".to_string(),
        other => error_text(other),
    }
}

fn error_text(e: &fancy_regex::Error) -> String {
    let text = match e {
        fancy_regex::Error::ParseError(_, p) => p.to_string(),
        fancy_regex::Error::CompileError(c) => c.to_string(),
        fancy_regex::Error::RuntimeError(r) => r.to_string(),
        other => other.to_string(),
    };
    let mut chars = text.chars();
    match chars.next() {
        Some(first) => first.to_lowercase().chain(chars).collect(),
        None => "the pattern is not valid".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(pattern: &str, text: &str, with: &str) -> String {
        replace(&compile(pattern).unwrap(), text, with, true)
            .unwrap()
            .into_owned()
    }

    #[test]
    fn lookahead_and_lookbehind_work() {
        assert_eq!(run(r"\d+(?=\.)", "track 12.flac", "N"), "track N.flac");
        assert_eq!(run(r"(?<=_)\w+$", "IMG_draft", "final"), "IMG_final");
        assert_eq!(run(r"a(?!b)", "ab ac", "X"), "ab Xc");
        assert_eq!(run(r"(?<!x)y", "xy zy", "Y"), "xy zY");
    }

    #[test]
    fn plain_patterns_and_replacements_behave_as_before() {
        assert_eq!(run(r"^IMG_(\d+)", "IMG_4821", "shot-$1"), "shot-4821");
        assert_eq!(run(r"(?P<n>\d+)", "a1", "<${n}>"), "a<1>");
        assert_eq!(run("cost", "cost", "$$5"), "$5");
        assert_eq!(
            replace(&compile("a").unwrap(), "aaa", "b", false).unwrap(),
            "baa"
        );
    }

    #[test]
    fn backreferences_work() {
        assert_eq!(run(r"(\w)\1", "bookkeeper", "_"), "b___per");
    }

    #[test]
    fn broken_patterns_get_a_short_reason() {
        for (pattern, want) in [
            ("(\\d", "unclosed group"),
            ("[a", "unclosed character class"),
            ("a{2,1}", "invalid repetition count range"),
            ("x(?=\\d", "unclosed group"),
            ("(a)\\2", "invalid back reference to group 2"),
            ("\\k<nope>", "invalid back reference"),
        ] {
            let Err(CoreError::Pattern(reason)) = compile(pattern) else {
                panic!("{pattern} should not compile");
            };
            assert!(reason.starts_with(want), "{pattern}: {reason}");
            assert!(!reason.contains('\n'));
        }
    }

    #[test]
    fn case_can_be_ignored() {
        let re = compile_case("img", false).unwrap();
        assert!(is_match(&re, "IMG_1"));
        assert!(!is_match(&compile_case("img", true).unwrap(), "IMG_1"));
    }

    #[test]
    fn a_runaway_pattern_reports_instead_of_hanging() {
        let re = compile(r"(a+)+(?=b)\1").unwrap();
        let text = "a".repeat(40);
        assert!(replace(&re, &text, "", true).is_err());
        assert!(!is_match(&re, &text));
    }
}
