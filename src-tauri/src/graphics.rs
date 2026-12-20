use std::path::Path;

const CPU_TEXT: &str = "WEBKIT_SKIA_ENABLE_CPU_RENDERING";

pub fn prepare() {
    let nvidia = ["/proc/driver/nvidia/version", "/dev/nvidiactl"]
        .iter()
        .any(|p| Path::new(p).exists());
    for (key, value) in overrides(nvidia, |k| std::env::var_os(k).is_some()) {
        std::env::set_var(key, value);
    }
}

fn overrides(nvidia: bool, is_set: impl Fn(&str) -> bool) -> Vec<(&'static str, &'static str)> {
    if !nvidia || is_set(CPU_TEXT) {
        return Vec::new();
    }
    vec![(CPU_TEXT, "1")]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_nvidia_driver_gets_text_drawn_on_the_cpu() {
        assert_eq!(overrides(true, |_| false), vec![(CPU_TEXT, "1")]);
    }

    #[test]
    fn other_drivers_are_left_alone() {
        assert!(overrides(false, |_| false).is_empty());
    }

    #[test]
    fn a_value_the_user_set_is_kept() {
        assert!(overrides(true, |k| k == CPU_TEXT).is_empty());
    }
}
