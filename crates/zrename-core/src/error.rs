use std::path::PathBuf;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CoreError {
    #[error("io error at {path}: {source}")]
    Io {
        path: PathBuf,
        #[source]
        source: std::io::Error,
    },

    #[error("{0}")]
    Io0(#[from] std::io::Error),

    #[error("invalid regex in rule: {0}")]
    Regex(#[from] regex::Error),

    #[error("invalid regex in rule: {0}")]
    Pattern(String),

    #[error("invalid glob pattern: {0}")]
    Glob(#[from] globset::Error),

    #[error("preset error: {0}")]
    Preset(String),

    #[error("journal error: {0}")]
    Journal(String),

    #[error("csv error: {0}")]
    Csv(String),

    #[error("{0}")]
    Other(String),
}

impl CoreError {
    pub fn io(path: impl Into<PathBuf>, source: std::io::Error) -> Self {
        Self::Io {
            path: path.into(),
            source,
        }
    }

    pub fn other(msg: impl Into<String>) -> Self {
        Self::Other(msg.into())
    }

    pub fn reason(&self) -> String {
        match self {
            Self::Regex(e) => regex_reason(e),
            Self::Pattern(m) => m.clone(),
            Self::Glob(e) => e.kind().to_string(),
            Self::Csv(m) => m.clone(),
            other => other.to_string(),
        }
    }
}

pub fn regex_reason(e: &regex::Error) -> String {
    let text = e.to_string();
    text.lines()
        .rev()
        .find_map(|l| l.trim().strip_prefix("error: "))
        .or_else(|| text.lines().map(str::trim).find(|l| !l.is_empty()))
        .unwrap_or("the pattern is not valid")
        .to_string()
}

pub type Result<T> = std::result::Result<T, CoreError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_broken_pattern_is_explained_in_one_line_without_the_pattern_itself() {
        for (pattern, want) in [
            ("(?i)(\\d", "unclosed group"),
            ("[a", "unclosed character class"),
            ("a{2,1}", "invalid repetition count range"),
        ] {
            let e = CoreError::from(regex::Regex::new(pattern).unwrap_err());
            let reason = e.reason();
            assert!(reason.starts_with(want), "{pattern}: {reason}");
            assert!(!reason.contains('\n'));
            assert!(!reason.contains("(?i)"));
        }
    }
}
