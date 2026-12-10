//! Preliminary exact-ID dependency checks, not a version solver.
use std::collections::BTreeSet;
#[derive(Debug, PartialEq, Eq)]
pub struct ModSpec { pub id: String, pub requires: Vec<String>, pub conflicts: Vec<String> }
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Issue { Duplicate(String), Missing(String,String), Conflict(String,String) }
pub fn inspect(mods: &[ModSpec]) -> Vec<Issue> {
    let mut ids=BTreeSet::new();
    let mut issues=BTreeSet::new();
    for m in mods { if !ids.insert(m.id.as_str()) { issues.insert(Issue::Duplicate(m.id.clone())); } }
    for m in mods {
        for r in &m.requires { if !ids.contains(r.as_str()) { issues.insert(Issue::Missing(m.id.clone(),r.clone())); } }
        for c in &m.conflicts { if ids.contains(c.as_str()) {
            let (a,b)=if m.id<=*c {(&m.id,c)}else{(c,&m.id)};
            issues.insert(Issue::Conflict(a.clone(),b.clone()));
        } }
    }
    issues.into_iter().collect()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn reports_missing_and_conflicts() {
        let mods=[ModSpec{id:"a".into(),requires:vec!["b".into()],conflicts:vec!["c".into()]},ModSpec{id:"c".into(),requires:vec![],conflicts:vec!["a".into()]}];
        assert_eq!(inspect(&mods),vec![Issue::Missing("a".into(),"b".into()),Issue::Conflict("a".into(),"c".into())]);
    }
}
