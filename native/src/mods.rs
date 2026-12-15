//! Exact-ID checks and bounded exact-version dependency resolution.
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

/// Exact version catalog. Deliberately does not interpret Fabric/Forge range syntax.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Requirement { pub id: String, pub versions: Vec<String> }
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Candidate {
    pub id: String,
    pub version: String,
    pub minecraft: String,
    pub loader: String,
    pub requires: Vec<Requirement>,
    pub conflicts: Vec<String>,
}
#[derive(Debug, PartialEq, Eq)]
pub enum ResolutionError { InvalidCatalog, Unsatisfiable, SearchLimit }

fn valid_token(s: &str) -> bool {
    !s.is_empty() && s.len() <= 128 && s.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b,b'.'|b'-'|b'_'|b'+'))
}
fn valid_requirement(r: &Requirement) -> bool {
    valid_token(&r.id) && r.versions.len() <= 64 && r.versions.iter().all(|v| valid_token(v))
}
fn matches_requirement(c: &Candidate, r: &Requirement) -> bool {
    c.id == r.id && (r.versions.is_empty() || r.versions.contains(&c.version))
}
/// Resolve required dependencies with bounded backtracking. Catalog order is
/// preference order, not semantic version order. Empty versions means any.
pub fn resolve(catalog: &[Candidate], requested: &[Requirement], minecraft: &str, loader: &str)
    -> Result<Vec<Candidate>, ResolutionError> {
    if catalog.len()>2048 || requested.len()>128 || !valid_token(minecraft) || !valid_token(loader)
        || !requested.iter().all(valid_requirement) {
        return Err(ResolutionError::InvalidCatalog);
    }
    let mut keys = BTreeSet::new();
    for c in catalog {
        if ![&c.id,&c.version,&c.minecraft,&c.loader].iter().all(|s| valid_token(s))
            || c.requires.len()>64 || c.conflicts.len()>64
            || !c.requires.iter().all(valid_requirement)
            || !c.conflicts.iter().all(|s| valid_token(s))
            || !keys.insert((&c.id,&c.version,&c.minecraft,&c.loader)) {
            return Err(ResolutionError::InvalidCatalog);
        }
    }
    let candidates: Vec<_> = catalog.iter().filter(|c| c.minecraft==minecraft && c.loader==loader).collect();
    let mut selected = std::collections::BTreeMap::new();
    let mut budget = 10000usize;
    if search(&candidates, requested.to_vec(), &mut selected, &mut budget)? {
        Ok(selected.into_values().cloned().collect())
    } else { Err(ResolutionError::Unsatisfiable) }
}
fn search<'a>(
    catalog: &[&'a Candidate], mut pending: Vec<Requirement>,
    selected: &mut std::collections::BTreeMap<String, &'a Candidate>, budget: &mut usize,
) -> Result<bool, ResolutionError> {
    if *budget==0 { return Err(ResolutionError::SearchLimit); }
    *budget-=1;
    // Consume already-selected requirements iteratively, including dependency cycles.
    let req = loop {
        match pending.pop() {
            None => return Ok(true),
            Some(r) => match selected.get(&r.id) {
                Some(c) if matches_requirement(c,&r) => continue,
                Some(_) => return Ok(false),
                None => break r,
            }
        }
    };
    if selected.len()>=128 || pending.len()>8192 { return Err(ResolutionError::SearchLimit); }
    for &c in catalog {
        if !matches_requirement(c,&req) || c.conflicts.contains(&c.id)
            || selected.values().any(|other| c.conflicts.contains(&other.id) || other.conflicts.contains(&c.id)) { continue; }
        selected.insert(c.id.clone(),c);
        let mut next=pending.clone();
        next.extend(c.requires.iter().cloned());
        if search(catalog,next,selected,budget)? { return Ok(true); }
        selected.remove(&c.id);
    }
    Ok(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn req(id:&str, versions:&[&str])->Requirement {
        Requirement{id:id.into(),versions:versions.iter().map(|v|v.to_string()).collect()}
    }
    fn candidate(id:&str,version:&str,requires:Vec<Requirement>)->Candidate {
        Candidate{id:id.into(),version:version.into(),minecraft:"1.21.11".into(),loader:"fabric".into(),requires,conflicts:vec![]}
    }
    #[test] fn resolves_transitive_and_backtracks() {
        let catalog=[candidate("a","2",vec![req("b",&["2"])]),candidate("a","1",vec![req("b",&["1"])]),candidate("b","1",vec![])];
        let result=resolve(&catalog,&[req("a",&[])],"1.21.11","fabric").unwrap();
        assert_eq!(result.iter().map(|c|c.version.as_str()).collect::<Vec<_>>(),vec!["1","1"]);
        assert_eq!(resolve(&catalog,&[req("a",&["2"])],"1.21.11","fabric"),Err(ResolutionError::Unsatisfiable));
    }
    #[test] fn handles_cycles_and_conflicts() {
        let a=candidate("a","1",vec![req("b",&[])]);
        let mut b=candidate("b","1",vec![req("a",&[])]);
        assert_eq!(resolve(&[a.clone(),b.clone()],&[req("a",&[])],"1.21.11","fabric").unwrap().len(),2);
        b.conflicts.push("a".into());
        assert_eq!(resolve(&[a,b],&[req("a",&[])],"1.21.11","fabric"),Err(ResolutionError::Unsatisfiable));
    }

    #[test] fn reports_missing_and_conflicts() {
        let mods=[ModSpec{id:"a".into(),requires:vec!["b".into()],conflicts:vec!["c".into()]},ModSpec{id:"c".into(),requires:vec![],conflicts:vec!["a".into()]}];
        assert_eq!(inspect(&mods),vec![Issue::Missing("a".into(),"b".into()),Issue::Conflict("a".into(),"c".into())]);
    }
}
