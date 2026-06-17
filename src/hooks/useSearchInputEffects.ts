import { useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { SLASH_BOARD_RESULT_LIMIT } from "../constants/ui";
import type {
  ErrorScope,
  ResultContextSession,
  SearchResult,
  SlashBoardScope,
} from "../types";
import { fallbackResults } from "../utils/resultMergeUtils";
import {
  mergeSlashBoardResultGroups,
  slashBoardPreviewQueries,
  slashBoardStaticResults,
} from "../utils/slashBoardUtils";
import { settingsSearchResult } from "../utils/settingsUtils";

const SEARCH_DEBOUNCE_MS = 160;

type UseSearchInputEffectsOptions = {
  contextSession: ResultContextSession | null;
  query: string;
  slashBoardActive: boolean;
  slashBoardScope: SlashBoardScope;
  slashBoardRevision: number;
  toolMenuAlias: string;
  visibleSlashBoardScopes: Array<{ id: SlashBoardScope }>;
  reserveSearchRequestId: () => number;
  isLatestSearchRequest: (requestId: number) => boolean;
  invokeSearchWithRecents: (
    searchQuery: string,
    requestId?: number,
  ) => Promise<SearchResult[] | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setSlashBoardResults: Dispatch<SetStateAction<SearchResult[]>>;
  setSlashBoardScope: Dispatch<SetStateAction<SlashBoardScope>>;
  setSelectedIndex: Dispatch<SetStateAction<number>>;
  setIsSearching: Dispatch<SetStateAction<boolean>>;
  setActionMessage: (message: string) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useSearchInputEffects({
  contextSession,
  query,
  slashBoardActive,
  slashBoardScope,
  slashBoardRevision,
  toolMenuAlias,
  visibleSlashBoardScopes,
  reserveSearchRequestId,
  isLatestSearchRequest,
  invokeSearchWithRecents,
  setSearchResults,
  setSlashBoardResults,
  setSlashBoardScope,
  setSelectedIndex,
  setIsSearching,
  setActionMessage,
  showError,
  clearError,
}: UseSearchInputEffectsOptions) {
  const slashBoardWasActiveRef = useRef(false);

  useEffect(() => {
    const wasActive = slashBoardWasActiveRef.current;
    slashBoardWasActiveRef.current = slashBoardActive;

    if (!slashBoardActive) {
      setSlashBoardResults([]);
      return;
    }

    if (!wasActive) {
      setSlashBoardScope(visibleSlashBoardScopes[0]?.id ?? "all");
      setSelectedIndex(0);
      return;
    }

    if (visibleSlashBoardScopes.some((scope) => scope.id === slashBoardScope)) {
      return;
    }

    setSlashBoardScope(visibleSlashBoardScopes[0]?.id ?? "all");
    setSelectedIndex(0);
  }, [slashBoardActive, slashBoardScope, visibleSlashBoardScopes]);

  useEffect(() => {
    if (!slashBoardActive) {
      return;
    }

    let cancelled = false;
    const previewQueries = slashBoardPreviewQueries(slashBoardScope, toolMenuAlias);
    const staticResults = slashBoardStaticResults(slashBoardScope, settingsSearchResult());
    setSelectedIndex(0);

    async function invokeSlashBoardSearch(searchQuery: string) {
      return invoke<SearchResult[]>("search_with_recents", {
        query: searchQuery,
        requestId: 0,
      });
    }

    async function loadSlashBoardResults() {
      try {
        const groups = await Promise.all(
          previewQueries.map((previewQuery) =>
            invokeSlashBoardSearch(previewQuery).catch(() => fallbackResults(previewQuery)),
          ),
        );
        if (cancelled) {
          return;
        }

        const nextResults = mergeSlashBoardResultGroups(
          [staticResults, ...groups],
          SLASH_BOARD_RESULT_LIMIT,
        );
        setSlashBoardResults(nextResults);
        setActionMessage(nextResults.length > 0 ? "Slash Board" : "没有匹配结果");
        clearError();
      } catch (error) {
        if (cancelled) {
          return;
        }
        setSlashBoardResults([]);
        showError("搜索", "Slash Board 加载失败", error);
      }
    }

    loadSlashBoardResults();

    return () => {
      cancelled = true;
    };
  }, [slashBoardActive, slashBoardScope, slashBoardRevision, toolMenuAlias]);

  useEffect(() => {
    if (contextSession || slashBoardActive) {
      return;
    }

    const requestId = reserveSearchRequestId();
    const searchQuery = query;

    if (searchQuery.trim().length === 0) {
      setIsSearching(false);
    }

    async function runSearch() {
      if (!isLatestSearchRequest(requestId)) {
        return;
      }

      if (searchQuery.trim().length > 0) {
        setIsSearching(true);
      }
      try {
        const response = await invokeSearchWithRecents(searchQuery, requestId);
        if (response !== null) {
          setSearchResults(response);
          setSelectedIndex(0);
          setActionMessage(response.length > 0 ? "Enter 执行，Esc 清空" : "没有匹配结果");
        }
      } catch (error) {
        if (isLatestSearchRequest(requestId)) {
          const fallback = fallbackResults(searchQuery);
          setSearchResults(fallback);
          setSelectedIndex(0);
          setActionMessage("浏览器预览模式，使用 mock 结果");
          showError("搜索", "搜索失败", error);
        }
      } finally {
        // The streamed file-results event may still arrive after this resolves,
        // but the first batch is enough to drop the progress bar.
        if (isLatestSearchRequest(requestId)) {
          setIsSearching(false);
        }
      }
    }

    const timeoutId = window.setTimeout(runSearch, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeoutId);
      if (isLatestSearchRequest(requestId)) {
        reserveSearchRequestId();
        setIsSearching(false);
      }
    };
  }, [contextSession, query, slashBoardActive]);
}
