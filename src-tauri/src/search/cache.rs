use super::CachedSearchResults;
use std::collections::VecDeque;
use std::time::{Duration, Instant};

pub struct SearchResultCache {
    max_entries: usize,
    ttl: Duration,
    entries: VecDeque<SearchResultCacheEntry>,
}

struct SearchResultCacheEntry {
    key: String,
    cached_at: Instant,
    value: CachedSearchResults,
}

impl SearchResultCache {
    pub fn new(max_entries: usize, ttl: Duration) -> Self {
        Self {
            max_entries,
            ttl,
            entries: VecDeque::new(),
        }
    }

    pub fn get(&mut self, key: &str) -> Option<CachedSearchResults> {
        self.remove_expired();
        let index = self.entries.iter().position(|entry| entry.key == key)?;
        let entry = self.entries.remove(index)?;
        let value = entry.value.clone();
        self.entries.push_front(entry);
        Some(value)
    }

    pub fn insert(&mut self, key: String, value: CachedSearchResults) {
        self.remove_expired();
        if let Some(index) = self.entries.iter().position(|entry| entry.key == key) {
            self.entries.remove(index);
        }

        self.entries.push_front(SearchResultCacheEntry {
            key,
            cached_at: Instant::now(),
            value,
        });

        while self.entries.len() > self.max_entries {
            self.entries.pop_back();
        }
    }

    pub fn clear_icon_paths(&mut self) {
        for entry in &mut self.entries {
            for result in &mut entry.value.results {
                result.icon_path = None;
            }
        }
    }

    fn remove_expired(&mut self) {
        let ttl = self.ttl;
        self.entries
            .retain(|entry| entry.cached_at.elapsed() <= ttl);
    }
}
