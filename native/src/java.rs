//! Pure runtime selection; no executable discovery or downloads.
use crate::required_java;
pub fn compatible(have: u8, minecraft: &str, loader: &str) -> bool {
    required_java(minecraft).is_some_and(|need| have>=need && !(need==8 && loader.eq_ignore_ascii_case("forge") && have!=8))
}
pub fn choose(installed: &[u8], minecraft: &str, loader: &str) -> Option<u8> {
    installed.iter().copied().filter(|v| compatible(*v,minecraft,loader)).min()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn selects_runtime() {
        assert_eq!(choose(&[21,17,8],"1.20.4","fabric"),Some(17));
        assert_eq!(choose(&[17,21],"1.12.2","forge"),None);
        assert_eq!(choose(&[17,8],"1.12.2","forge"),Some(8));
        assert_eq!(choose(&[21],"snapshot","fabric"),None);
    }
}
