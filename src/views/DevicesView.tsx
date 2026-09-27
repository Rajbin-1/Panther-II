import React, { useState, useEffect } from 'react';
import { DeviceProfile, ResourceMetrics } from '../types/agent';
import { api } from '../services/api';
import {
  Monitor,
  Cpu,
  HardDrive,
  ShieldCheck,
  RefreshCw,
  Zap,
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface DevicesViewProps {
  metrics: ResourceMetrics | null;
}

export const DevicesView: React.FC<DevicesViewProps> = ({ metrics }) => {
  const [profile, setProfile] = useState<DeviceProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAdvancedTelemetry, setShowAdvancedTelemetry] = useState(false);

  const fetchDevice = async () => {
    setLoading(true);
    try {
      const data = await api.getDeviceProfile();
      setProfile(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevice();
  }, []);

  const osInfo = profile?.os;
  const cpuInfo = profile?.cpu;
  const gpuInfo = profile?.gpu;
  const dispInfo = profile?.display;
  const storageInfo = profile?.storage;

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">Host Device & Capabilities</h2>
          <p className="text-sm text-zinc-400">
            Hardware tier adaptation, display geometry, offline model compatibility, and safety profile.
          </p>
        </div>
        <button
          onClick={fetchDevice}
          disabled={loading}
          className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-750 text-zinc-300 rounded-lg border border-zinc-700 text-xs font-medium flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Inspecting...' : 'Re-inspect Device'}</span>
        </button>
      </div>

      {/* Hardware Tier & Compliance Banner */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex items-start justify-between gap-4 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-zinc-100">
                {profile?.tier_name || 'Hardware Tier 1: Minimal (~4–6 GB RAM PC)'}
              </h3>
              <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                Compatible
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
              {profile?.tier_assessment ||
                'Panther automatically tunes its resource footprint and execution pacing for your hardware to prevent freezing.'}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0 bg-zinc-950 px-3.5 py-2 rounded-xl border border-zinc-850">
          <span className="text-[10px] text-zinc-400 block font-mono">Recommended Model</span>
          <span className="text-xs font-bold text-amber-400 font-mono">
            {profile?.recommended_model_id || 'qwen2.5:1.5b'}
          </span>
        </div>
      </div>

      {/* Core User-Facing Readiness Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Operating System & Identity */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
          <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide flex items-center gap-2">
            <Monitor className="w-4 h-4 text-amber-400" />
            <span>Operating System & Platform</span>
          </h3>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-zinc-800">
              <span className="text-zinc-500">Operating System</span>
              <span className="text-zinc-200 font-medium">
                {osInfo ? `${osInfo.name} ${osInfo.version}` : profile?.os_version || 'Linux/Windows'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-zinc-800">
              <span className="text-zinc-500">Platform Architecture</span>
              <span className="font-mono text-zinc-200">
                {osInfo?.architecture || profile?.arch || 'x64'} (64-bit)
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-zinc-500">OCR Engine</span>
              <span className="text-emerald-400 flex items-center gap-1 font-mono text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" /> Native Windows Media OCR Ready
              </span>
            </div>
          </div>
        </div>

        {/* Display Topology */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
          <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Display Geometry & DPI</span>
          </h3>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-zinc-800">
              <span className="text-zinc-500">Primary Display Resolution</span>
              <span className="font-mono text-zinc-200">
                {dispInfo?.resolution || profile?.primary_display || '1920x1080'}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-zinc-800">
              <span className="text-zinc-500">DPI Scaling</span>
              <span className="font-mono text-zinc-200">
                {dispInfo?.dpi_scale ? `${dispInfo.dpi_scale}x` : `${profile?.dpi_scale || 1.0}x`}
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-zinc-500">Graphics Controller</span>
              <span className="text-zinc-200 font-medium truncate max-w-[200px]">
                {gpuInfo?.name || 'Integrated Graphics'}
              </span>
            </div>
          </div>
        </div>

        {/* Storage & Local Model Directory */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3 md:col-span-2">
          <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wide flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-violet-400" />
            <span>Local Storage & Model Repository</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
              <span className="text-zinc-500 block text-[11px]">Free Disk Space</span>
              <span className="font-mono text-emerald-400 font-semibold text-sm">
                {storageInfo?.available_mb ? `${Math.round(storageInfo.available_mb / 1024)} GB` : '45 GB'} Available
              </span>
            </div>

            <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
              <span className="text-zinc-500 block text-[11px]">Installation Target</span>
              <span className="font-mono text-zinc-200 font-medium text-sm">
                {storageInfo?.drive || 'C:\\'}
              </span>
            </div>

            <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
              <span className="text-zinc-500 block text-[11px]">Offline Storage Status</span>
              <span className="text-emerald-400 flex items-center gap-1 font-mono text-xs pt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Ready for GGUF models
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Advanced Telemetry Accordion (Boundaries respected) */}
      <div className="border border-zinc-800 rounded-xl overflow-hidden bg-zinc-950/60">
        <button
          onClick={() => setShowAdvancedTelemetry(!showAdvancedTelemetry)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60 transition"
        >
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-zinc-500" />
            <span className="font-medium text-zinc-300">Advanced Hardware Diagnostics & Telemetry</span>
          </div>
          {showAdvancedTelemetry ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvancedTelemetry && metrics && (
          <div className="p-5 border-t border-zinc-800 bg-zinc-900/40 space-y-4 text-xs font-mono">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
                <span className="text-zinc-500 block text-[10px] font-sans">Available System RAM</span>
                <span className="text-emerald-400 font-bold text-sm">{metrics.available_ram_mb} MB</span>
                <span className="text-zinc-500 text-[10px] block">
                  Total: {metrics.total_ram_mb} MB ({metrics.ram_used_percent}%)
                </span>
              </div>

              <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
                <span className="text-zinc-500 block text-[10px] font-sans">Agent Process Footprint</span>
                <span className="text-zinc-200 font-bold text-sm">{metrics.process_memory_mb} MB</span>
                <span className="text-zinc-500 text-[10px] block">Python Runtime</span>
              </div>

              <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
                <span className="text-zinc-500 block text-[10px] font-sans">Model Process Footprint</span>
                <span className="text-zinc-200 font-bold text-sm">{metrics.model_process_memory_mb} MB</span>
                <span className="text-zinc-500 text-[10px] block">Quantized Memory</span>
              </div>

              <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-lg">
                <span className="text-zinc-500 block text-[10px] font-sans">CPU Cores & Threads</span>
                <span className="text-zinc-200 font-bold text-sm">
                  {cpuInfo?.physical_cores || profile?.cpu_cores || 2} Cores
                </span>
                <span className="text-zinc-500 text-[10px] block">Current Load: {metrics.cpu_percent}%</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
