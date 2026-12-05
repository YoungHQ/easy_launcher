use super::diagnostics::{provider_tier_label, search_source_label};
use super::scoring::{
    alias_boost, alias_results, compare_results, dedupe_results, filter_excluded_results,
    match_score, normalize_query, pinned_score, query_selection_score, source_weight,
};
use super::*;
use std::time::Instant;

pub struct SearchCore {
    pub(super) providers: Vec<Box<dyn SearchProvider + Send + Sync>>,
}
impl SearchCore {
    pub fn new(providers: Vec<Box<dyn SearchProvider + Send + Sync>>) -> Self {
        Self { providers }
    }

    #[allow(dead_code)]
    pub fn search(
        &self,
        query: &str,
        context: &SearchContext<'_>,
        limit: usize,
    ) -> Vec<SearchResult> {
        self.search_with_diagnostics(query, context, limit, false)
            .results
    }

    pub fn search_with_diagnostics(
        &self,
        query: &str,
        context: &SearchContext<'_>,
        limit: usize,
        cache_hit: bool,
    ) -> SearchExecution {
        self.search_with_cancellation(query, context, limit, cache_hit, || false)
    }

    pub fn search_with_cancellation(
        &self,
        query: &str,
        context: &SearchContext<'_>,
        limit: usize,
        cache_hit: bool,
        should_cancel: impl Fn() -> bool,
    ) -> SearchExecution {
        self.search_with_filter(
            query,
            context,
            limit,
            cache_hit,
            "all".into(),
            |_| true,
            should_cancel,
        )
    }

    pub fn search_tier_with_cancellation(
        &self,
        tier: ProviderTier,
        query: &str,
        context: &SearchContext<'_>,
        limit: usize,
        cache_hit: bool,
        should_cancel: impl Fn() -> bool,
    ) -> SearchExecution {
        self.search_with_filter(
            query,
            context,
            limit,
            cache_hit,
            provider_tier_label(tier),
            |provider| provider.provider_tier() == tier,
            should_cancel,
        )
    }

    fn search_with_filter(
        &self,
        query: &str,
        context: &SearchContext<'_>,
        limit: usize,
        cache_hit: bool,
        tier_label: String,
        provider_filter: impl Fn(&(dyn SearchProvider + Send + Sync)) -> bool,
        should_cancel: impl Fn() -> bool,
    ) -> SearchExecution {
        let started_at = Instant::now();
        let normalized_query = normalize_query(query);
        let mut results = Vec::new();
        let mut provider_timings = Vec::new();
        let mut cancelled = false;

        for provider in &self.providers {
            if should_cancel() {
                cancelled = true;
                break;
            }

            let provider_source = provider.source();
            let provider_name = provider.provider_id().to_string();
            let provider_tier = provider.provider_tier();
            if !provider_filter(provider.as_ref()) {
                continue;
            }
            let provider_source_label = provider_source.map(search_source_label);

            if let Some(source) = provider_source {
                if !context.enabled_sources.contains(&source) {
                    provider_timings.push(ProviderTiming {
                        provider: provider_name,
                        source: provider_source_label,
                        tier: provider_tier_label(provider_tier),
                        duration_ms: 0,
                        result_count: 0,
                        skipped: true,
                    });
                    continue;
                }
            } else if !provider.should_search(context) {
                provider_timings.push(ProviderTiming {
                    provider: provider_name,
                    source: provider_source_label,
                    tier: provider_tier_label(provider_tier),
                    duration_ms: 0,
                    result_count: 0,
                    skipped: true,
                });
                continue;
            }

            let provider_started_at = Instant::now();
            let provider_results = provider.search(&normalized_query, context);
            let provider_duration_ms = provider_started_at.elapsed().as_millis();
            let provider_result_count = provider_results.len();
            results.extend(provider_results);
            provider_timings.push(ProviderTiming {
                provider: provider_name,
                source: provider_source_label,
                tier: provider_tier_label(provider_tier),
                duration_ms: provider_duration_ms,
                result_count: provider_result_count,
                skipped: false,
            });

            if should_cancel() {
                cancelled = true;
                break;
            }
        }

        results.extend(alias_results(&normalized_query, context));

        let dedupe_started_at = Instant::now();
        let mut results = if cancelled {
            Vec::new()
        } else {
            dedupe_results(results)
        };
        let mut stage_timings = vec![StageTiming {
            stage: "dedupe".into(),
            duration_ms: dedupe_started_at.elapsed().as_millis(),
            item_count: results.len(),
        }];

        let exclude_started_at = Instant::now();
        filter_excluded_results(&mut results, context.exclusion_rules);
        stage_timings.push(StageTiming {
            stage: "exclude".into(),
            duration_ms: exclude_started_at.elapsed().as_millis(),
            item_count: results.len(),
        });

        let score_started_at = Instant::now();
        for result in &mut results {
            let match_score = match_score(&normalized_query, &result.title, &result.subtitle);
            result.score += match_score;
            result.score += alias_boost(&normalized_query, context, result);
            result.score += pinned_score(context, result);
            result.score += query_selection_score(context, result);
            result.score *= source_weight(context, result);
        }
        stage_timings.push(StageTiming {
            stage: "score".into(),
            duration_ms: score_started_at.elapsed().as_millis(),
            item_count: results.len(),
        });

        let sort_started_at = Instant::now();
        results.sort_by(|left, right| compare_results(left, right));
        let results = results.into_iter().take(limit).collect::<Vec<_>>();
        stage_timings.push(StageTiming {
            stage: "sort-limit".into(),
            duration_ms: sort_started_at.elapsed().as_millis(),
            item_count: results.len(),
        });
        let diagnostics = SearchDiagnostics {
            total_duration_ms: started_at.elapsed().as_millis(),
            provider_timings,
            stage_timings,
            result_count: results.len(),
            query_length: query.chars().count(),
            cache_hit,
            cancelled,
            tier: tier_label,
        };

        SearchExecution {
            results,
            diagnostics,
        }
    }
}

pub fn merge_ranked_results(results: Vec<SearchResult>, limit: usize) -> Vec<SearchResult> {
    let mut results = dedupe_results(results);
    results.sort_by(|left, right| compare_results(left, right));
    results.into_iter().take(limit).collect()
}
impl dyn SearchProvider + Send + Sync {
    fn should_search(&self, context: &SearchContext<'_>) -> bool {
        [
            SearchSource::Calculator,
            SearchSource::Ai,
            SearchSource::Tools,
        ]
        .iter()
        .any(|source| context.enabled_sources.contains(source))
    }
}
