use super::{ProviderTier, SearchDiagnostics, SearchSource};

pub fn cached_search_diagnostics(
    query: &str,
    result_count: usize,
    tier: impl Into<String>,
) -> SearchDiagnostics {
    SearchDiagnostics {
        total_duration_ms: 0,
        provider_timings: Vec::new(),
        stage_timings: Vec::new(),
        result_count,
        query_length: query.chars().count(),
        cache_hit: true,
        cancelled: false,
        tier: tier.into(),
    }
}
pub fn log_search_diagnostics(diagnostics: &SearchDiagnostics) {
    #[cfg(debug_assertions)]
    {
        eprintln!("{}", format_search_diagnostics(diagnostics));
    }

    #[cfg(not(debug_assertions))]
    {
        let _ = diagnostics;
    }
}

#[cfg(any(debug_assertions, test))]
pub fn format_search_diagnostics(diagnostics: &SearchDiagnostics) -> String {
    let providers = diagnostics
        .provider_timings
        .iter()
        .map(|timing| {
            let source = timing.source.as_deref().unwrap_or("shared");
            let skipped = if timing.skipped { " skipped" } else { "" };
            format!(
                "{}({source}):{}ms/{}{}",
                timing.provider, timing.duration_ms, timing.result_count, skipped
            )
        })
        .collect::<Vec<_>>()
        .join(", ");
    let stages = diagnostics
        .stage_timings
        .iter()
        .map(|timing| {
            format!(
                "{}:{}ms/{}",
                timing.stage, timing.duration_ms, timing.item_count
            )
        })
        .collect::<Vec<_>>()
        .join(", ");

    format!(
        "[search perf] tier={} query_len={} cache_hit={} cancelled={} total={}ms results={} providers=[{}] stages=[{}]",
        diagnostics.tier,
        diagnostics.query_length,
        diagnostics.cache_hit,
        diagnostics.cancelled,
        diagnostics.total_duration_ms,
        diagnostics.result_count,
        providers,
        stages
    )
}

pub(super) fn provider_tier_label(tier: ProviderTier) -> String {
    match tier {
        ProviderTier::Fast => "fast",
        ProviderTier::Slow => "slow",
    }
    .into()
}

pub(super) fn search_source_label(source: SearchSource) -> String {
    match source {
        SearchSource::Apps => "apps",
        SearchSource::Files => "files",
        SearchSource::Calculator => "calculator",
        SearchSource::System => "system",
        SearchSource::Ai => "ai",
        SearchSource::Phrase => "phrase",
        SearchSource::WebSearch => "web-search",
        SearchSource::Tools => "tools",
    }
    .into()
}
