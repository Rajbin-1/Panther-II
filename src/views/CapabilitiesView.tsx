import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { CapabilityItem, CapabilityCategoryItem } from '../types/agent';
import {
  Wrench,
  Search,
  Terminal,
  Folder,
  Code2,
  Cpu,
  Monitor,
  Globe,
  Sliders,
  Play,
  CheckCircle2,
  AlertTriangle,
  Shield,
  Clock,
  Layers,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RefreshCw
} from 'lucide-react';

export const CapabilitiesView: React.FC = () => {
  const [capabilities, setCapabilities] = useState<CapabilityItem[]>([]);
  const [categories, setCategories] = useState<CapabilityCategoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCap, setSelectedCap] = useState<CapabilityItem | null>(null);
  const [paramInputs, setParamInputs] = useState<Record<string, any>>({});
  const [executingCapId, setExecutingCapId] = useState<string | null>(null);
  const [executionResult, setExecutionResult] = useState<any>(null);

  const fetchCapabilitiesData = async () => {
    setIsLoading(true);
    try {
      const [capsRes, catsRes] = await Promise.all([
        api.getCapabilities(),
        api.getCapabilityCategories(),
      ]);
      setCapabilities(capsRes.capabilities || []);
      setCategories(catsRes.categories || []);
    } catch (err) {
      console.error('Failed to load capabilities:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCapabilitiesData();
  }, []);

  const handleSelectCap = (cap: CapabilityItem) => {
    if (selectedCap?.id === cap.id) {
      setSelectedCap(null);
      setExecutionResult(null);
      return;
    }
    setSelectedCap(cap);
    setExecutionResult(null);
    // Initialize default inputs
    const defaults: Record<string, any> = {};
    if (cap.parameters) {
      for (const [key, schema] of Object.entries(cap.parameters)) {
        defaults[key] = schema.default !== undefined ? schema.default : '';
      }
    }
    setParamInputs(defaults);
  };

  const handleExecute = async (cap: CapabilityItem) => {
    setExecutingCapId(cap.id);
    setExecutionResult(null);
    try {
      // Clean inputs
      const cleaned: Record<string, any> = {};
      for (const [k, v] of Object.entries(paramInputs)) {
        if (v !== '' && v !== undefined) {
          cleaned[k] = v;
        }
      }
      const res = await api.runCapability(cap.id, cleaned);
      setExecutionResult(res);
    } catch (err: any) {
      setExecutionResult({ success: false, error: err.message || 'Execution failed' });
    } finally {
      setExecutingCapId(null);
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Application Management':
        return <Cpu className="w-4 h-4 text-sky-400" />;
      case 'File System':
        return <Folder className="w-4 h-4 text-amber-400" />;
      case 'Developer & Git':
        return <Code2 className="w-4 h-4 text-emerald-400" />;
      case 'Project Operations':
        return <Layers className="w-4 h-4 text-indigo-400" />;
      case 'Terminal & Shell':
        return <Terminal className="w-4 h-4 text-purple-400" />;
      case 'System & Settings':
        return <Sliders className="w-4 h-4 text-cyan-400" />;
      case 'GUI Automation':
        return <Monitor className="w-4 h-4 text-rose-400" />;
      case 'Browser & Web':
        return <Globe className="w-4 h-4 text-blue-400" />;
      default:
        return <Wrench className="w-4 h-4 text-zinc-400" />;
    }
  };

  const filteredCaps = capabilities.filter((cap) => {
    const matchesCategory = selectedCategory === 'All' || cap.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      !q ||
      cap.id.toLowerCase().includes(q) ||
      cap.name.toLowerCase().includes(q) ||
      cap.description.toLowerCase().includes(q) ||
      cap.category.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-zinc-900 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            <Sparkles className="w-4 h-4" />
            <span>Deterministic Execution Engine</span>
          </div>
          <h1 className="text-xl font-bold text-zinc-100">Capability Registry</h1>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            Panther integrates over 100 direct native OS capabilities. When decomposing multi-step tasks, Panther prioritizes direct deterministic tools over brittle GUI clicks whenever possible.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-zinc-950 border border-zinc-800 px-4 py-2.5 rounded-xl text-center">
            <div className="text-lg font-mono font-bold text-zinc-100">{capabilities.length}</div>
            <div className="text-[11px] text-zinc-500 font-medium">Verified Capabilities</div>
          </div>
          <button
            onClick={fetchCapabilitiesData}
            className="p-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl transition border border-zinc-700"
            title="Refresh Registry"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter and Category Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search capabilities by name, ID, or description (e.g., git.clone, fs.read_file)..."
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-700"
            />
          </div>
        </div>

        {/* Category Pill Tabs */}
        <div className="flex flex-wrap gap-1.5 pb-2">
          <button
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
              selectedCategory === 'All'
                ? 'bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
            }`}
          >
            All ({capabilities.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              onClick={() => setSelectedCategory(cat.name)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                selectedCategory === cat.name
                  ? 'bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              {getCategoryIcon(cat.name)}
              <span>{cat.name}</span>
              <span className="text-[10px] text-zinc-500 ml-0.5 font-mono">({cat.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Capabilities List */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-zinc-500">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-zinc-400" />
          Loading verified capabilities...
        </div>
      ) : filteredCaps.length === 0 ? (
        <div className="p-12 text-center text-xs text-zinc-500 bg-zinc-900 border border-zinc-800 rounded-xl">
          No capabilities found matching "{searchQuery}".
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredCaps.map((cap) => {
            const isSelected = selectedCap?.id === cap.id;
            return (
              <div
                key={cap.id}
                className={`bg-zinc-900 border rounded-xl p-4 transition-all duration-150 ${
                  isSelected ? 'border-zinc-600 bg-zinc-850 shadow-md' : 'border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-400">{cap.id}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                        {cap.category}
                      </span>
                    </div>
                    <h3 className="text-sm font-medium text-zinc-100">{cap.name}</h3>
                    <p className="text-xs text-zinc-400 line-clamp-2">{cap.description}</p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-mono font-medium ${
                        cap.safety_level === 'SAFE'
                          ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-900'
                          : cap.safety_level === 'CONFIRM_IF_DESTRUCTIVE'
                          ? 'bg-amber-950/60 text-amber-400 border border-amber-900'
                          : 'bg-rose-950/60 text-rose-400 border border-rose-900'
                      }`}
                    >
                      {cap.safety_level}
                    </span>

                    <button
                      onClick={() => handleSelectCap(cap)}
                      className={`px-2.5 py-1 text-xs rounded-lg font-medium flex items-center gap-1 transition ${
                        isSelected
                          ? 'bg-zinc-700 text-zinc-100'
                          : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-300 border border-zinc-700'
                      }`}
                    >
                      <span>{isSelected ? 'Close' : 'Run / Inspect'}</span>
                      {isSelected ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>
                </div>

                {/* Expandable Execution & Parameter Inspector */}
                {isSelected && (
                  <div className="mt-4 pt-4 border-t border-zinc-800 space-y-3">
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wide">
                        Parameters Schema
                      </div>
                      {Object.keys(cap.parameters || {}).length === 0 ? (
                        <div className="text-xs text-zinc-500 italic">No parameters required.</div>
                      ) : (
                        <div className="space-y-2">
                          {Object.entries(cap.parameters).map(([paramName, schema]) => (
                            <div key={paramName} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <label className="font-mono text-zinc-300">
                                  {paramName}
                                  {schema.required && <span className="text-rose-400 ml-0.5">*</span>}
                                </label>
                                <span className="text-[10px] text-zinc-500 font-mono">({schema.type})</span>
                              </div>
                              <input
                                type="text"
                                value={paramInputs[paramName] ?? ''}
                                onChange={(e) =>
                                  setParamInputs((prev) => ({ ...prev, [paramName]: e.target.value }))
                                }
                                placeholder={schema.description || `Enter ${paramName}...`}
                                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-zinc-700"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <Shield className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Offline deterministic execution</span>
                      </div>

                      <button
                        onClick={() => handleExecute(cap)}
                        disabled={executingCapId === cap.id}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium rounded-lg text-xs flex items-center gap-1.5 transition shadow-sm"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>{executingCapId === cap.id ? 'Running...' : 'Execute Capability'}</span>
                      </button>
                    </div>

                    {/* Result Output Display */}
                    {executionResult && (
                      <div className="mt-3 p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-semibold flex items-center gap-1.5 ${
                              executionResult.success ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {executionResult.success ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            {executionResult.success ? 'Execution Succeeded' : 'Execution Failed'}
                          </span>
                          {executionResult.duration_ms !== undefined && (
                            <span className="font-mono text-zinc-500 text-[11px]">
                              {executionResult.duration_ms} ms
                            </span>
                          )}
                        </div>
                        <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto p-2 bg-zinc-900/60 rounded border border-zinc-850 max-h-48">
                          {JSON.stringify(executionResult, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
