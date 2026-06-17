import type { Dispatch, SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { DEFAULT_SEARCH_WEIGHTS } from "../constants/appConstants";
import type {
  ActionNoticeAction,
  ErrorScope,
  SearchResult,
  SearchSourceSettings,
  SearchWeightSettings,
} from "../types";
import { searchSourcesEqual, searchWeightsEqual } from "../utils/equality";

type UseSearchSettingsActionsOptions = {
  query: string;
  searchSources: SearchSourceSettings;
  searchWeights: SearchWeightSettings;
  setSearchSources: Dispatch<SetStateAction<SearchSourceSettings>>;
  setSearchWeights: Dispatch<SetStateAction<SearchWeightSettings>>;
  invokeSearchWithRecents: (searchQuery: string) => Promise<SearchResult[] | null>;
  setSearchResults: (nextResults: SearchResult[]) => void;
  setActionMessage: (message: string) => void;
  setActionMessageWithActions: (message: string, actions: ActionNoticeAction[]) => void;
  showError: (scope: ErrorScope, title: string, error?: unknown) => void;
  clearError: () => void;
};

export function useSearchSettingsActions({
  query,
  searchSources,
  searchWeights,
  setSearchSources,
  setSearchWeights,
  invokeSearchWithRecents,
  setSearchResults,
  setActionMessage,
  setActionMessageWithActions,
  showError,
  clearError,
}: UseSearchSettingsActionsOptions) {
  const searchWeightsAreDefault = searchWeightsEqual(searchWeights, DEFAULT_SEARCH_WEIGHTS);

  async function updateSearchSource(key: keyof SearchSourceSettings, value: boolean) {
    const previousSources = searchSources;
    const nextSources = { ...searchSources, [key]: value };
    setSearchSources(nextSources);

    try {
      await invoke("set_search_source_settings", {
        settings: nextSources,
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (searchSourcesEqual(previousSources, nextSources)) {
        setActionMessage("搜索源设置已保存");
      } else {
        setActionMessageWithActions("搜索源设置已保存", [
          {
            id: "restoreSearchSources",
            label: "撤销",
            sources: previousSources,
            expectedSources: nextSources,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setSearchSources(previousSources);
      showError("配置", "搜索源设置保存失败", error);
    }
  }

  async function updateSearchWeight(key: keyof SearchWeightSettings, value: number) {
    const previousWeights = searchWeights;
    const nextWeights = { ...searchWeights, [key]: value };
    setSearchWeights(nextWeights);

    try {
      await invoke("set_search_weight_settings", {
        settings: nextWeights,
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      if (searchWeightsEqual(previousWeights, nextWeights)) {
        setActionMessage("搜索权重已保存");
      } else {
        setActionMessageWithActions("搜索权重已保存", [
          {
            id: "restoreSearchWeights",
            label: "撤销",
            weights: previousWeights,
            expectedWeights: nextWeights,
          },
        ]);
      }
      clearError();
    } catch (error) {
      setSearchWeights(previousWeights);
      showError("配置", "搜索权重保存失败", error);
    }
  }

  async function resetSearchWeights() {
    const previousWeights = searchWeights;
    const nextWeights = { ...DEFAULT_SEARCH_WEIGHTS };
    setSearchWeights(nextWeights);

    try {
      await invoke("set_search_weight_settings", {
        settings: nextWeights,
      });
      const response = await invokeSearchWithRecents(query);
      if (response !== null) {
        setSearchResults(response);
      }
      setActionMessageWithActions("搜索权重已恢复默认", [
        {
          id: "restoreSearchWeights",
          label: "撤销",
          weights: previousWeights,
          expectedWeights: nextWeights,
        },
      ]);
      clearError();
    } catch (error) {
      setSearchWeights(previousWeights);
      showError("配置", "搜索权重恢复默认失败", error);
    }
  }

  return {
    searchWeightsAreDefault,
    updateSearchSource,
    updateSearchWeight,
    resetSearchWeights,
  };
}
