import { getStytchBearerForTensrApi, getTensrApiHeaders } from '@/utils/auth';
import { getUsageTracker } from '@/utils/usage-tracker';
import { tensrApiUrl } from '@/lib/tensr-api-url';
import { datasetIdFromSchemaPath, fetchDatasetSchema } from '@/lib/dataset-schema-fetch';
import { ApiRequestError } from '@/lib/api-error';
import { handleUnauthorizedResponse } from '@/lib/session-expired';
import type { PlaybookProposedAction, PrepPlaybookStep } from '@/lib/chat-pending-action';

export type RecipeReferenceFile = {
  label: string;
  filename?: string;
  dataset_id?: string;
  note?: string;
};

/** Table settings a recipe applies to every table: decimals (0 to 3) and the base shown. */
export type RecipeTableDefaults = {
  decimal_places?: number;
  show_bases?: boolean;
};

export type SavedRecipe = {
  recipe_id: string;
  version: number;
  name: string;
  project_id: string;
  ops: unknown[];
  created_from: string;
  description?: string;
  when_to_use?: string;
  instructions?: string;
  reference_files?: RecipeReferenceFile[];
  applies_as_house_style?: boolean;
  table_defaults?: RecipeTableDefaults;
};

function mapDatasetListRow(d: Record<string, unknown>) {
  const filename = String(d.original_filename || 'Dataset');
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : 'csv';
  const nRows = Number(d.n_rows) || 0;
  const nCols = Number(d.n_cols) || 0;
  const size = Number(d.byte_size) > 0 ? Number(d.byte_size) : Math.max(nRows * nCols * 12, 1);
  const id = String(d.dataset_id ?? '');
  return {
    projectId: id,
    projectName: filename,
    id,
    name: filename,
    updatedAt: String(d.updated_at ?? ''),
    createdAt: String(d.updated_at ?? ''),
    sourceType: 'file' as const,
    size,
    status: 'ready' as const,
    files: [{ path: filename, type: ext, size }],
    ownerType: d.owner_type === 'organization' ? ('organization' as const) : ('user' as const),
    ownerId: String(d.owner_id ?? ''),
  };
}

/**
 * High-frequency collab/health/poll endpoints — tracking these floods POST /usage/track.
 * `/datasets/.../runs` matches list polls; `/datasets/analysis-runs/` is the per-run
 * poller (TEN-272) — note `analysis-runs` does not contain the `/runs` substring.
 */
export function shouldSkipUsageTracking(endpoint: string): boolean {
  const path = endpoint.split('?')[0] || '';
  if (path === '/sessions' || path.startsWith('/sessions/')) return true;
  if (path.includes('/analysis-runs')) return true;
  if (path.includes('/runs')) return true;
  if (path.startsWith('/usage/')) return true;
  if (path === '/assistant/capabilities' || path === '/health') return true;
  return false;
}

// Generic API client with authentication
class ApiClient {
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = getStytchBearerForTensrApi();

    if (!token) {
      throw new Error('No authentication token found');
    }

    const url = tensrApiUrl(endpoint);

    const startTime = performance.now();
    let requestSize = 0;
    let responseSize = 0;

    // Calculate request size
    if (options.body) {
      if (options.body instanceof FormData) {
        // FormData size estimation
        requestSize = JSON.stringify(Array.from(options.body.entries())).length;
      } else if (typeof options.body === 'string') {
        requestSize = new Blob([options.body]).size;
      } else {
        requestSize = JSON.stringify(options.body).length;
      }
    }

    try {
      const method = (options.method || 'GET').toUpperCase();
      const schemaId = method === 'GET' ? datasetIdFromSchemaPath(endpoint) : null;
      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      };
      const response = schemaId
        ? await fetchDatasetSchema(schemaId, { headers, cache: 'no-store' })
        : await fetch(url, {
            ...options,
            cache: 'no-store',
            headers,
          });

      // Calculate response size
      const responseClone = response.clone();
      const responseText = await responseClone.text();
      responseSize = new Blob([responseText]).size;

      if (!response.ok) {
        const errorText = await response.text();
        if (handleUnauthorizedResponse(response)) {
          throw new ApiRequestError(401, errorText);
        }
        throw new ApiRequestError(response.status, errorText);
      }

      const duration = performance.now() - startTime;
      const data = JSON.parse(responseText);

      // Skip noisy collab/health polls — they were flooding POST /usage/track.
      if (!shouldSkipUsageTracking(endpoint)) {
        try {
          const usageTracker = getUsageTracker(() => getStytchBearerForTensrApi());
          usageTracker.trackAPICall(endpoint, options.method || 'GET', {
            duration,
            requestSize,
            responseSize,
            dataProcessed: requestSize + responseSize,
            metadata: {
              statusCode: response.status,
            },
          });
        } catch (trackingError) {
          // Don't fail the request if tracking fails
          console.warn('Failed to track API usage:', trackingError);
        }
      }

      return data;
    } catch (error) {
      const duration = performance.now() - startTime;

      if (!shouldSkipUsageTracking(endpoint)) {
        try {
          const usageTracker = getUsageTracker(() => getStytchBearerForTensrApi());
          usageTracker.trackAPICall(endpoint, options.method || 'GET', {
            duration,
            requestSize,
            responseSize,
            metadata: {
              error: error instanceof Error ? error.message : 'Unknown error',
            },
          });
        } catch {
          // Ignore tracking errors
        }
      }

      throw error;
    }
  }

  private async requestText(endpoint: string, options: RequestInit = {}): Promise<string> {
    const token = getStytchBearerForTensrApi();
    const response = await fetch(tensrApiUrl(endpoint), {
      ...options,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });
    const text = await response.text();
    if (!response.ok) {
      throw new ApiRequestError(response.status, text);
    }
    return text;
  }

  // Projects API
  projects = {
    list: async () => {
      const token = getStytchBearerForTensrApi();
      if (!token) {
        throw new Error('No authentication token found');
      }
      const headers = getTensrApiHeaders({ 'Content-Type': 'application/json' });

      const res = await fetch(tensrApiUrl('/datasets/?scope=all'), {
        headers,
        cache: 'no-store',
      });
      if (!res.ok) {
        const text = await res.text();
        if (handleUnauthorizedResponse(res, 'projects.list')) {
          throw new Error(`API Error: 401 - ${text}`);
        }
        throw new Error(`API Error: ${res.status} - ${text}`);
      }
      const rows = await res.json();
      if (!Array.isArray(rows)) {
        return [];
      }
      return rows.map((d: Record<string, unknown>) => mapDatasetListRow(d));
    },

    get: async (id: string) => {
      const token = getStytchBearerForTensrApi();
      if (!token) {
        throw new Error('No authentication token found');
      }
      const headers = getTensrApiHeaders({ 'Content-Type': 'application/json' });

      const dsRes = await fetchDatasetSchema(id, {
        headers,
        cache: 'no-store',
      });
      if (dsRes.ok) {
        const schema = await dsRes.json();
        const label = (schema.original_filename && String(schema.original_filename)) || 'Dataset';
        return {
          projectId: id,
          projectName: label,
          id,
          name: label,
          path: id,
          sourceType: 'file',
        };
      }

      if (dsRes.status === 403) {
        const errorText = await dsRes.text();
        throw new Error(`Dataset not accessible with current organization context: ${errorText}`);
      }
      if (dsRes.status === 401) {
        handleUnauthorizedResponse(dsRes, 'projects.get');
      }
      const errorText = await dsRes.text();
      throw new Error(
        dsRes.status === 404
          ? 'Dataset not found'
          : `Failed to load dataset: ${dsRes.status} - ${errorText}`
      );
    },
  };

  // Users API
  users = {
    get: (id: string) => this.request<any>(`/users/${id}`),

    update: (id: string, data: any) =>
      this.request<any>(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  };

  // Billing API
  billing = {
    subscription: () => this.request<any>('/billing/subscription'),

    invoices: () => this.request<any[]>('/billing/invoices'),

    usageStats: () => this.request<any>('/usage/stats'),

    paymentMethods: () => this.request<any[]>('/billing/payment-methods'),

    plans: () => this.request<any[]>('/billing/plans'),

    cancelSubscription: (data: any) =>
      this.request<any>('/billing/cancel-subscription', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    createPaymentIntent: (data: any) =>
      this.request<any>('/billing/create-payment-intent', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    addPaymentMethod: (data: any) =>
      this.request<any>('/billing/payment-methods', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    deletePaymentMethod: (id: string) =>
      this.request<void>(`/billing/payment-methods/${id}`, { method: 'DELETE' }),

    updateSubscription: (data: any) =>
      this.request<any>('/billing/update-subscription', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    referral: () =>
      this.request<{ code: string; ledger: unknown[]; referee_trial_days: number }>(
        '/billing/referral'
      ),

    projectCheckout: (origin_dataset_id: string) =>
      this.request<any>('/billing/project-checkout', {
        method: 'POST',
        body: JSON.stringify({ origin_dataset_id }),
      }),
  };

  // Organizations API
  organizations = {
    list: () => this.request<any[]>('/api/organizations'),

    get: (id: string) => this.request<any>(`/api/organizations/${id}`),

    create: (data: any) =>
      this.request<any>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    update: (id: string, data: any) =>
      this.request<any>(`/api/organizations/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    delete: (id: string) => this.request<void>(`/api/organizations/${id}`, { method: 'DELETE' }),

    members: (id: string) => this.request<any[]>(`/api/organizations/${id}/members`),

    addMember: (id: string, data: any) =>
      this.request<any>(`/api/organizations/${id}/members`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    removeMember: (orgId: string, memberId: string) =>
      this.request<void>(`/api/organizations/${orgId}/members/${memberId}`, { method: 'DELETE' }),

    teams: (id: string) => this.request<any[]>(`/api/organizations/${id}/teams`),

    createTeam: (id: string, data: any) =>
      this.request<any>(`/api/organizations/${id}/teams`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateTeam: (orgId: string, teamId: string, data: any) =>
      this.request<any>(`/api/organizations/${orgId}/teams/${teamId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    deleteTeam: (orgId: string, teamId: string) =>
      this.request<void>(`/api/organizations/${orgId}/teams/${teamId}`, { method: 'DELETE' }),
  };

  // Plugins API
  plugins = {
    list: () => this.request<any[]>('/plugins'),

    get: (id: string) => this.request<any>(`/plugins/${id}`),

    downloadUrl: (id: string) => this.request<any>(`/plugins/${id}/download-url`),

    access: (id: string) =>
      this.request<import('@/types/plugin').PluginAccessResponse>(`/plugins/${id}/access`),

    installed: () =>
      this.request<import('@/types/plugin').PluginInstalledListResponse>('/plugins/installed'),

    install: (id: string) =>
      this.request<import('@/types/plugin').PluginInstallResponse>(`/plugins/${id}/install`, {
        method: 'POST',
      }),

    uninstall: (id: string) =>
      this.request<{ message: string; pluginId: string }>(`/plugins/${id}/install`, {
        method: 'DELETE',
      }),

    execute: (id: string, data: any, config?: any) =>
      this.request<any>(`/plugins/${id}/execute`, {
        method: 'POST',
        body: JSON.stringify({ data, config }),
      }),

    purchase: (id: string, data: any) =>
      this.request<import('@/types/plugin').PluginPurchaseResponse>(`/plugins/${id}/purchase`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    upload: (data: FormData) =>
      this.request<any>('/plugins/upload', {
        method: 'POST',
        body: data,
        headers: {}, // Let browser set content-type for FormData
      }),

    reviewQueue: () =>
      this.request<{ items: import('@/types/plugin').PluginRecord[] }>(
        '/plugins/admin/review-queue'
      ),

    review: (
      id: string,
      body: {
        status: 'APPROVED' | 'REJECTED' | 'PENDING';
        notes?: string;
        version?: string;
      }
    ) =>
      this.request<{ message: string; plugin: import('@/types/plugin').PluginRecord }>(
        `/plugins/admin/${id}/review`,
        { method: 'POST', body: JSON.stringify(body) }
      ),
  };

  // Creator dashboard API (tensr-api app/routers/plugins.py — creator + Stripe Connect)
  creator = {
    stats: () => this.request<import('@/types/plugin').CreatorStats>('/creator/stats'),

    plugins: () =>
      this.request<import('@/types/plugin').CreatorPluginSummary[]>('/creator/plugins'),

    connectOnboarding: (returnTo?: string) =>
      this.request<import('@/types/plugin').ConnectOnboardingResponse>(
        '/creator/connect/onboarding',
        {
          method: 'POST',
          body: JSON.stringify({ returnTo }),
        }
      ),

    connectStatus: () =>
      this.request<import('@/types/plugin').ConnectStatusResponse>('/creator/connect/status'),
  };

  // Analysis API
  analysis = {
    // Factor analysis
    pca: (data: any) =>
      this.request<any>('/api/analysis/perform-pca', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    efa: (data: any) =>
      this.request<any>('/api/analysis/perform-efa', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    factorAnalysis: (data: any) =>
      this.request<any>('/api/analysis/factor-analysis', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Clustering
    kmeans: (data: any) =>
      this.request<any>('/api/analysis/clustering/kmeans', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    hierarchicalClustering: (data: any) =>
      this.request<any>('/api/analysis/clustering/hierarchical', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    dbscan: (data: any) =>
      this.request<any>('/api/analysis/clustering/dbscan', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Time series
    arima: (data: any) =>
      this.request<any>('/api/analysis/time-series/arima', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    exponentialSmoothing: (data: any) =>
      this.request<any>('/api/analysis/time-series/exponential-smoothing', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    seasonalDecomposition: (data: any) =>
      this.request<any>('/api/analysis/time-series/seasonal-decomposition', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Machine learning
    decisionTree: (data: any) =>
      this.request<any>('/api/analysis/ml/decision-tree', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    randomForest: (data: any) =>
      this.request<any>('/api/analysis/ml/random-forest', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    neuralNetwork: (data: any) =>
      this.request<any>('/api/analysis/ml/neural-network', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    svm: (data: any) =>
      this.request<any>('/api/analysis/ml/svm', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Model selection
    automatedModelSelection: (data: any) =>
      this.request<any>('/api/analysis/model-selection/automated', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    hyperparameterTuning: (data: any) =>
      this.request<any>('/api/analysis/model-selection/hyperparameter-tuning', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // GLM models
    logisticRegression: (data: any) =>
      this.request<any>('/api/analysis/glm/logistic', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    poissonRegression: (data: any) =>
      this.request<any>('/api/analysis/glm/poisson', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    mixedModel: (data: any) =>
      this.request<any>('/api/analysis/glm/mixed-model', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Survival analysis
    kaplanMeier: (data: any) =>
      this.request<any>('/api/analysis/survival/kaplan-meier', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    coxRegression: (data: any) =>
      this.request<any>('/api/analysis/survival/cox-regression', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    logRankTest: (data: any) =>
      this.request<any>('/api/analysis/survival/log-rank-test', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Structural Equation Modeling
    sem: (data: any) =>
      this.request<any>('/api/analysis/sem', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    // Regression / ANOVA / correlations (tensr-api datasets analyze)
    regression: (data: {
      datasetId: string;
      dependent: string;
      predictors: string[];
      controls?: string[];
    }) =>
      this.datasets.analyze.run(data.datasetId, 'linear_regression', {
        dependent: data.dependent,
        independents: [...data.predictors, ...(data.controls ?? [])],
      }),

    anova: (data: {
      datasetId: string;
      dependent: string;
      independent?: string;
      groups?: string[];
    }) =>
      this.datasets.analyze.run(data.datasetId, 'anova_oneway', {
        group_column: data.independent || data.groups?.[0],
        value_column: data.dependent,
        post_hoc: 'none',
      }),

    correlations: (data: { datasetId: string; variables: string[] }) =>
      this.datasets.analyze.run(data.datasetId, 'correlation', {
        columns: data.variables,
        method: 'pearson',
      }),

    list: (datasetId: string) => this.datasets.analyze.listRuns(datasetId),

    get: (runId: string) => this.request<any>(`/datasets/analysis-runs/${runId}`),

    // Clustering (structured)
    clustering: {
      kmeans: (data: {
        datasetId: string;
        variables: string[];
        k: number;
        maxIterations?: number;
        tolerance?: number;
        projectId?: string;
      }) =>
        this.request<any>('/analysis/clustering/kmeans', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      hierarchical: (data: {
        datasetId: string;
        variables: string[];
        linkage?: string;
        distanceMetric?: string;
        nClusters?: number;
        projectId?: string;
      }) =>
        this.request<any>('/analysis/clustering/hierarchical', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      dbscan: (data: {
        datasetId: string;
        variables: string[];
        eps: number;
        minSamples: number;
        projectId?: string;
      }) =>
        this.request<any>('/analysis/clustering/dbscan', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
    },

    // Simulations
    simulation: {
      power: (data: {
        analysisType: string;
        effectSize?: number;
        sampleSizes?: number[];
        alpha?: number;
        power?: number;
        alternative?: string;
        testType?: string;
      }) =>
        this.request<any>('/analysis/simulation/power', {
          method: 'POST',
          body: JSON.stringify(data),
        }),

      whatIf: (data: {
        analysisId: string;
        scenario: string;
        variableChanges?: Record<string, any>;
        datasetId?: string;
      }) =>
        this.request<any>('/analysis/simulation/what-if', {
          method: 'POST',
          body: JSON.stringify(data),
        }),
    },
  };

  // Collaboration sessions (tensr-api)
  collaboration = {
    sessions: () => this.request<any[]>('/sessions'),

    getSession: (id: string) => this.request<any>(`/sessions/${id}`),

    // A session always forks `datasetId` — there is no filePath-only collaboration
    // (see `app/routers/sessions.py::CreateSessionBody`).
    createSession: (data: { datasetId: string; fileName: string; userName: string }) =>
      this.request<any>('/sessions', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    joinSession: (id: string, data?: { userName?: string }) =>
      this.request<any>(`/sessions/${id}/join`, {
        method: 'POST',
        body: JSON.stringify(data ?? {}),
      }),

    leaveSession: (id: string) =>
      this.request<any>(`/sessions/${id}/leave`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),

    updateParticipantRole: (sessionId: string, userId: string, role: 'Editor' | 'Viewer') =>
      this.request<any>(`/sessions/${sessionId}/participants/${userId}/role`, {
        method: 'POST',
        body: JSON.stringify({ role }),
      }),

    /** Host only: overwrite the source dataset with the fork's current data, then
     * discard the fork. */
    saveBack: (id: string) =>
      this.request<{ success: boolean; message: string; datasetId: string }>(
        `/sessions/${id}/save-back`,
        { method: 'POST', body: JSON.stringify({}) }
      ),

    /** Host only: drop the fork's changes entirely and end the session. */
    discard: (id: string) =>
      this.request<{ success: boolean; message: string }>(`/sessions/${id}/discard`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
  };

  // Feedback API
  feedback = {
    submit: (data: any) =>
      this.request<any>('/feedback', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  };

  /** tensr-api `/assistant/*` — dataset-scoped tutor / intent. */
  assistant = {
    signExport: (key: string) =>
      this.request<{ filename: string; url: string; expires: number }>('/assistant/exports/sign', {
        method: 'POST',
        body: JSON.stringify({ key }),
      }),

    parseIntent: (data: {
      datasetId: string;
      message: string;
      conversationHistory?: Array<{ role: string; content: string }>;
      glossary?: string | null;
    }) =>
      this.request<{
        status: string;
        interpretation: string;
        analysis_type?: string | null;
        request_body?: Record<string, unknown> | null;
        plan_summary?: string | null;
        clarification_questions?: string[];
        validation_errors?: string[];
        reason_if_unsupported?: string | null;
        intent_kind?: 'analysis' | 'action' | null;
        action_type?: string | null;
        action_spec?: Record<string, unknown> | null;
        auto_execute?: boolean;
      }>('/assistant/parse-intent', {
        method: 'POST',
        body: JSON.stringify({
          dataset_id: data.datasetId,
          message: data.message,
          conversation_history: data.conversationHistory ?? null,
          glossary: data.glossary ?? null,
        }),
      }),
    executeAction: (data: {
      datasetId: string;
      actionType: string;
      actionSpec?: Record<string, unknown> | null;
    }) =>
      this.request<{
        ok: boolean;
        action_type: string;
        answer_markdown: string;
        answer_summary?: string;
        filters?: Array<{ columnId: string; operator: string; value: unknown }>;
        matched_rows?: number;
        total_rows?: number;
        requires_confirm?: boolean;
        apply_to_ui?: boolean;
        chart?: Record<string, unknown>;
        error?: string;
        repair?: {
          reason?: string;
          suggested_columns?: string[];
          suggested_spec?: Record<string, unknown> | null;
        };
      }>('/assistant/execute-action', {
        method: 'POST',
        body: JSON.stringify({
          dataset_id: data.datasetId,
          action_type: data.actionType,
          action_spec: data.actionSpec ?? null,
        }),
      }),
    synthesizeReport: (data: {
      report: Record<string, unknown>;
      datasetId?: string | null;
      userQuestion?: string | null;
      prepLog?: string | null;
      chartAssets?: Array<{ title?: string; kind?: string; note?: string }>;
      executionSummary?: string | null;
      useLlm?: boolean;
    }) =>
      this.request<{
        markdown: string;
        source: 'llm' | 'template';
      }>('/assistant/synthesize-report', {
        method: 'POST',
        body: JSON.stringify({
          report: data.report,
          dataset_id: data.datasetId ?? null,
          user_question: data.userQuestion ?? null,
          prep_log: data.prepLog ?? null,
          chart_assets: data.chartAssets ?? null,
          execution_summary: data.executionSummary ?? null,
          use_llm: data.useLlm ?? true,
        }),
      }),
    suggestAnalyses: (data: {
      datasetId: string;
      conversationHistory?: Array<{ role: string; content: string }>;
    }) =>
      this.request<{
        suggestions: Array<{
          analysis_type: string;
          rationale: string;
          request_body: Record<string, unknown>;
        }>;
        source: string;
      }>('/assistant/suggest-analyses', {
        method: 'POST',
        body: JSON.stringify({
          dataset_id: data.datasetId,
          conversation_history: data.conversationHistory ?? null,
        }),
      }),
    discardStagedImports: (datasetIds: string[]) =>
      this.request<{ ok: boolean; removed: string[] }>('/assistant/staged-imports/discard', {
        method: 'POST',
        body: JSON.stringify({ dataset_ids: datasetIds }),
      }),
    agentLoop: (data: {
      message: string;
      mode: 'ask' | 'plan' | 'agent';
      datasetId?: string | null;
      openDatasets?: Array<{
        dataset_id: string;
        label?: string | null;
        filename?: string | null;
      }>;
      conversationHistory?: Array<{ role: string; content: string }>;
      glossary?: string | null;
      approvedToolCall?: {
        tool_call_id: string;
        name: string;
        args: Record<string, unknown>;
        rationale?: string;
        why_this_test?: string;
        confidence?: number;
      } | null;
      approvedToolCalls?: Array<{
        tool_call_id: string;
        name: string;
        args: Record<string, unknown>;
        rationale?: string;
        why_this_test?: string;
        confidence?: number;
      }> | null;
    }) =>
      this.request<import('@/lib/run-agent-loop').AgentLoopResponse>('/assistant/agent-loop', {
        method: 'POST',
        body: JSON.stringify({
          message: data.message,
          mode: data.mode,
          dataset_id: data.datasetId ?? null,
          open_datasets: data.openDatasets ?? [],
          conversation_history: data.conversationHistory ?? null,
          glossary: data.glossary ?? null,
          approved_tool_call: data.approvedToolCall ?? null,
          approved_tool_calls: data.approvedToolCalls ?? null,
        }),
      }),
    /** Deterministic, LLM-free inspection of one agent-driven data-prep playbook step. */
    prepPlaybookStep: (data: { datasetId: string; step?: PrepPlaybookStep | null }) =>
      this.request<{
        step: PrepPlaybookStep;
        step_index: number;
        total_steps: number;
        title: string;
        status: 'issue_found' | 'clean';
        summary: string;
        details: string[];
        proposed_action: PlaybookProposedAction | null;
        is_last_step: boolean;
        stats?: Record<string, unknown>;
      }>('/assistant/prep-playbook/step', {
        method: 'POST',
        body: JSON.stringify({
          dataset_id: data.datasetId,
          step: data.step ?? null,
        }),
      }),
    /** Generic executor for a playbook step's `proposed_action` — an existing data_ops
     *  endpoint (impute-missing / remove-duplicates / handle-outliers / fix-data-types). */
    applyPlaybookAction: (action: PlaybookProposedAction) =>
      this.request<Record<string, unknown>>(action.endpoint, {
        method: action.method || 'POST',
        body: JSON.stringify(action.body),
      }),
  };
  datasets = {
    create: (data: any) =>
      this.request<any>('/datasets', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      this.request<{ deleted: boolean; dataset_id: string }>(`/datasets/${id}`, {
        method: 'DELETE',
      }),

    rename: (id: string, original_filename: string) =>
      this.request<{ dataset_id: string; original_filename: string }>(`/datasets/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ original_filename }),
      }),

    exportUrl: (id: string, format: 'csv' | 'json' | 'sav' = 'csv') =>
      tensrApiUrl(`/datasets/${id}/export?format=${format}`),

    get: (id: string) => this.request<any>(`/datasets/${id}`),

    getMetadata: (datasetId: string) =>
      this.request<{
        dataset_id: string;
        active_weight_column?: string | null;
        weight_columns?: string[] | null;
        columns?: {
          name: string;
          label?: string | null;
          value_labels?: Record<string, unknown> | null;
          binary_dichotomy?: boolean | null;
        }[];
        multiple_response_sets?: {
          type?: string | null;
          columns?: (string | { column?: string | null })[] | null;
        }[];
        operation_list?: { schema_version?: number; ops?: unknown[] } | null;
      }>(`/datasets/${datasetId}/metadata`),

    listRecipes: () => this.request<{ recipes: SavedRecipe[] }>('/datasets/recipes'),

    getHouseStyleRecipe: () =>
      this.request<{ recipe: SavedRecipe | null; standing_instructions: string }>(
        '/datasets/recipes/house-style'
      ),

    saveRecipe: (body: {
      project_id: string;
      name: string;
      ops: unknown[];
      created_from: 'history' | 'plan' | 'manual';
      column_map?: Record<string, string>;
      parent_recipe_id?: string | null;
      description?: string;
      when_to_use?: string;
      instructions?: string;
      reference_files?: RecipeReferenceFile[];
      applies_as_house_style?: boolean;
      table_defaults?: RecipeTableDefaults;
    }) =>
      this.request<SavedRecipe>('/datasets/recipes', {
        method: 'POST',
        body: JSON.stringify(body),
      }),

    updateRecipeInstructions: (
      recipeId: string,
      version: number,
      body: {
        name?: string;
        description?: string;
        when_to_use?: string;
        instructions?: string;
        reference_files?: RecipeReferenceFile[];
        applies_as_house_style?: boolean;
        table_defaults?: RecipeTableDefaults;
        ops?: unknown[];
        column_map?: Record<string, string>;
      }
    ) =>
      this.request<SavedRecipe>(`/datasets/recipes/${recipeId}/versions/${version}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),

    runRecipe: (
      recipeId: string,
      version: number,
      body: {
        dataset_id: string;
        column_map?: Record<string, string>;
        inputs?: Record<string, string>;
      }
    ) =>
      this.request<{ dataset_id: string }>(
        `/datasets/recipes/${recipeId}/versions/${version}/run`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      ),

    exportRecipeScript: (recipeId: string, version: number) =>
      this.requestText(`/datasets/recipes/${recipeId}/versions/${version}/export.R`, {
        method: 'POST',
      }),

    chartData: (
      datasetId: string,
      body: {
        kind: string;
        x: string;
        y: string;
        x_label?: string;
        y_label?: string;
        filters?: { id: string; operator: string; value: unknown }[];
        row_uids?: string[];
        weight_column?: string | null;
        error_bars?: 'none' | 'se' | 'ci';
        label_column?: string | null;
        attribute_columns?: string[];
        attribute_labels?: Record<string, string>;
        persist?: boolean;
      }
    ) =>
      this.request<{
        dataset_id: string;
        n_rows: number;
        n_rows_filtered: number;
        chart: import('@/lib/analysis-report-types').AnalysisReportChart;
        provenance?: Record<string, unknown>;
        run_id?: string;
        report?: import('@/lib/analysis-report-types').AnalysisReport;
      }>(`/datasets/${datasetId}/chart-data`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),

    getSchema: (datasetId: string) =>
      this.request<{
        dataset_id: string;
        schema: {
          name: string;
          label?: string | null;
          type: string;
          measure?: string;
          missing_count: number;
        }[];
        n_rows: number;
        n_cols: number;
      }>(`/datasets/${datasetId}/schema`),

    getColumns: (datasetId: string) => this.request<any>(`/datasets/${datasetId}/columns`),

    getColumnInspector: (datasetId: string, columnId: string) =>
      this.request<any>(`/datasets/${datasetId}/columns/${columnId}/inspector`),

    getRows: (datasetId: string, params?: { offset?: number; limit?: number; filters?: any[] }) => {
      const searchParams = new URLSearchParams();
      if (params?.offset !== undefined) searchParams.append('offset', String(params.offset));
      if (params?.limit !== undefined) searchParams.append('limit', String(params.limit));
      if (params?.filters) searchParams.append('filters', JSON.stringify(params.filters));
      return this.request<any>(`/datasets/${datasetId}/rows?${searchParams.toString()}`);
    },

    createColumn: (datasetId: string, data: { name: string; expression: string }) =>
      this.request<any>(`/datasets/${datasetId}/columns`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    analyze: {
      run: (datasetId: string, op: string, body: Record<string, unknown>) =>
        this.request<import('@/lib/analysis-report-types').AnalyzeResponse>(
          `/datasets/${datasetId}/analyze/${op}`,
          {
            method: 'POST',
            body: JSON.stringify(body),
          }
        ),

      listRuns: (datasetId: string, cursor?: string) => {
        const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
        return this.request<{ dataset_id: string; runs: unknown[]; next_cursor?: string | null }>(
          `/datasets/${datasetId}/runs${query}`
        );
      },

      get: (runId: string) => this.request<any>(`/datasets/analysis-runs/${runId}`),

      recheckR: (runId: string) =>
        this.request<{ r_syntax_verification?: unknown }>(
          `/datasets/analysis-runs/${runId}/r-check`,
          { method: 'POST' }
        ),

      resolve: (runId: string, group?: string) => {
        const q = group ? `?group=${encodeURIComponent(group)}` : '';
        return this.request<{
          run_id: string;
          n: number;
          row_uids: string[];
          rows: Record<string, unknown>[];
          origin_dataset_id?: string;
          group?: string | null;
        }>(`/datasets/analysis-runs/${runId}/resolve${q}`);
      },

      cellProvenance: (runId: string, stubRowId: string, bannerId: string) => {
        const q =
          `?stub_row_id=${encodeURIComponent(stubRowId)}` +
          `&banner_id=${encodeURIComponent(bannerId)}`;
        return this.request<{
          run_id: string;
          stub_row_id: string;
          banner_id: string;
          provenance: {
            row_uid_bitset?: string;
            row_uid_bitset_miss_count?: number;
            provenance_unavailable?: string;
            n_uids?: number;
            origin_dataset_id?: string;
          };
          row_uid_order?: string[];
        }>(`/datasets/analysis-runs/${runId}/cell-provenance${q}`);
      },
    },

    tables: {
      create: (datasetId: string, body: Record<string, unknown>) =>
        this.request<any>(`/datasets/${datasetId}/tables`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      preview: (datasetId: string, body: Record<string, unknown>) =>
        this.request<any>(`/datasets/${datasetId}/tables/preview`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      refresh: (datasetId: string, specId: string) =>
        this.request<any>(`/datasets/${datasetId}/tables/${specId}/refresh`, { method: 'POST' }),
      batch: (datasetId: string, body: Record<string, unknown>) =>
        this.request<any>(`/datasets/${datasetId}/tables/batch`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      exportUrl: (datasetId: string, specId: string, kind: 'xlsx' | 'pptx' | 'docx') =>
        tensrApiUrl(`/datasets/${datasetId}/tables/${specId}/export.${kind}`),
    },

    weights: {
      rake: (datasetId: string, body: Record<string, unknown>) =>
        this.request<any>(`/datasets/${datasetId}/weights/rake`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
    },

    intake: {
      fuseDatasets: (body: Record<string, unknown>) =>
        this.request<any>('/datasets/intake/fuse-datasets', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
    },

    clientDeckJob: (datasetId: string, jobId: string) =>
      this.request<{
        ok?: boolean;
        job_id?: string;
        status?: string;
        stage?: string;
        message?: string;
        tables_done?: number;
        tables_total?: number;
        report_pages?: number;
        error?: string;
        result?: Record<string, unknown>;
      }>(`/datasets/${datasetId}/export/client-deck/jobs/${encodeURIComponent(jobId)}`),

    openEnd: {
      propose: (
        datasetId: string,
        body: { text_column: string; use_model?: boolean; confirm_verbatims_sent?: boolean }
      ) =>
        this.request<{ codes?: unknown[]; notice?: string; model_used?: boolean }>(
          `/datasets/${datasetId}/open-end/propose`,
          { method: 'POST', body: JSON.stringify(body) }
        ),
      apply: (datasetId: string, body: Record<string, unknown>) =>
        this.request<Record<string, unknown>>(`/datasets/${datasetId}/open-end/apply`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      sentiment: (
        datasetId: string,
        body: {
          text_column: string;
          use_model?: boolean;
          confirm_verbatims_sent?: boolean;
          overrides?: Record<string, string>;
          job_id?: string | null;
        }
      ) =>
        this.request<Record<string, unknown>>(`/datasets/${datasetId}/open-end/sentiment`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
    },

    techniques: {
      run: (datasetId: string, name: string, body: Record<string, unknown>) =>
        this.request<any>(`/datasets/${datasetId}/techniques/${name}`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
    },
  };

  execute = {
    python: (data: {
      code?: string;
      dataset_id?: string | null;
      save_as_dataset?: boolean;
      run_id?: string | null;
    }) =>
      this.request<{
        stdout: string | null;
        output: any;
        error: string | null;
        run_id?: string | null;
        derived_dataset_id?: string | null;
        derived_dataset?: {
          dataset_id: string;
          original_filename?: string;
          n_rows?: number;
          n_cols?: number;
          preview?: {
            headers: string[];
            rows: unknown[][];
            variable_names?: string[];
          };
          provenance?: Record<string, unknown>;
        };
      }>('/api/execute/python', {
        method: 'POST',
        body: JSON.stringify({
          code: data.code ?? '',
          dataset_id: data.dataset_id ?? null,
          save_as_dataset: Boolean(data.save_as_dataset),
          run_id: data.run_id ?? null,
        }),
      }),

    r: (data: { code: string; dataset_id?: string | null }) =>
      this.request<any>('/api/execute/r', {
        method: 'POST',
        body: JSON.stringify({ code: data.code, dataset_id: data.dataset_id ?? null }),
      }),
  };

  // AI API
  ai = {
    columnInsight: (data: { datasetId: string; columnId: string; stats?: any }) =>
      this.request<any>('/ai/column-insight', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    rowInsight: (data: { datasetId: string; rowId: string; rowData: Record<string, any> }) =>
      this.request<any>('/ai/row-insight', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    fixRow: (data: {
      datasetId: string;
      rowId: string;
      rowData: Record<string, any>;
      columnStats?: any;
    }) =>
      this.request<any>('/ai/fix-row', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    suggestTransformations: (data: {
      datasetId: string;
      columnId: string;
      columnType?: string;
      stats?: any;
    }) =>
      this.request<any>('/ai/suggest-transformations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    dataQualityScan: (data: { datasetId: string; datasetSchema?: any; columnStats?: any }) =>
      this.request<any>('/ai/data-quality-scan', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    explainResult: (data: {
      analysisType: string;
      results: any;
      context?: any;
      teachingMode?: boolean;
    }) =>
      this.request<any>('/ai/explain-result', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    relationships: (data: { datasetId: string; targetColumnId: string }) =>
      this.request<any>('/ai/relationships', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    newColumn: (data: { datasetSchema: any; instruction: string }) =>
      this.request<any>('/ai/new-column', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    filters: (data: { datasetSchema: any; instruction: string }) =>
      this.request<any>('/ai/filters', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    analysisPlanner: (data: { datasetSchema: any; question: string }) =>
      this.request<any>('/ai/analysis-planner', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    apaWriteup: (data: { analysisType: string; results: any; context: any }) =>
      this.request<any>('/ai/apa-writeup', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  };

  reportComments = {
    list: (reportId: string, datasetId: string) =>
      this.request<{ comments: Array<Record<string, unknown>> }>(
        `/reports/${encodeURIComponent(reportId)}/comments?dataset_id=${encodeURIComponent(datasetId)}`
      ),
    create: (
      reportId: string,
      body: {
        text: string;
        dataset_id: string;
        session_id?: string;
        parent_id?: string;
        anchor?: { kind: string; id: string };
      }
    ) =>
      this.request<{ comment: Record<string, unknown> }>(
        `/reports/${encodeURIComponent(reportId)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      ),
    resolve: (
      reportId: string,
      commentId: string,
      body: { resolved: boolean; dataset_id: string; session_id?: string }
    ) =>
      this.request<{ comment: Record<string, unknown> }>(
        `/reports/${encodeURIComponent(reportId)}/comments/${encodeURIComponent(commentId)}/resolve`,
        { method: 'POST', body: JSON.stringify(body) }
      ),
  };
}

export const apiClient = new ApiClient();
