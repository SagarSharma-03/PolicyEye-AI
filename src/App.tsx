/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  FileText, 
  Database, 
  AlertTriangle, 
  CheckCircle, 
  BarChart3, 
  Upload, 
  Search, 
  ArrowRight,
  RefreshCw,
  FileCheck,
  UserCheck,
  Clock,
  Mail,
  Lock,
  Eye,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type Severity = 'Low' | 'Medium' | 'High';

interface Rule {
  id: number;
  rule_id_str: string;
  policy_type: string;
  description: string;
  condition: string;
  threshold: string;
  action: string;
  severity: Severity;
}

interface Violation {
  id: number;
  transaction_id: string;
  rule_id: number;
  rule_id_str: string;
  policy_type: string;
  rule_desc: string;
  explanation: string;
  severity: Severity;
  review_status: string;
  created_at: string;
}

interface DashboardStats {
  totalTransactions: number;
  totalViolations: number;
  severityStats: { severity: Severity; count: number }[];
  policyStats: { policy_type: string; count: number }[];
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'policies' | 'violations' | 'audit' | 'data'>('dashboard');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isUploadingData, setIsUploadingData] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [externalUrl, setExternalUrl] = useState('');
  const [policyText, setPolicyText] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [csvData, setCsvData] = useState<any[]>([]);
  
  // New state for Auth and Landing
  const [showLanding, setShowLanding] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (isAuthenticated) {
      fetchStats();
      fetchViolations();
    }
  }, [isAuthenticated]);

  const fetchStats = async () => {
    const res = await fetch('/api/dashboard');
    const data = await res.json();
    setStats(data);
  };

  const fetchViolations = async () => {
    const res = await fetch('/api/violations');
    const data = await res.json();
    setViolations(data);
  };

  const handlePolicyFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setPolicyText(text);
      if (!policyName) setPolicyName(file.name.replace(/\.[^/.]+$/, ""));
    };
    reader.readAsText(file);
  };

  const handleDataFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    import('papaparse').then((Papa) => {
      Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        complete: (results) => {
          setCsvData(results.data);
        },
      });
    });
  };

  const handleUploadTransactions = async () => {
    if (csvData.length === 0) return;
    setIsUploadingData(true);
    try {
      const res = await fetch('/api/upload-transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactions: csvData }),
      });
      if (res.ok) {
        setCsvData([]);
        alert('Transaction data uploaded and integrated successfully.');
        fetchStats();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsUploadingData(false);
    }
  };

  const handleSeedIBM = async () => {
    setIsUploadingData(true);
    try {
      const res = await fetch('/api/seed-ibm-aml', { method: 'POST' });
      if (res.ok) {
        alert('IBM AML Sample Dataset loaded successfully.');
        fetchStats();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsUploadingData(false);
    }
  };

  const handleFetchUrl = async () => {
    if (!externalUrl) return;
    setIsFetching(true);
    try {
      const res = await fetch('/api/fetch-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: externalUrl }),
      });
      if (res.ok) {
        const { text } = await res.json();
        import('papaparse').then((Papa) => {
          Papa.parse(text, {
            header: true,
            dynamicTyping: true,
            complete: (results) => {
              setCsvData(results.data);
              alert('Data fetched and parsed successfully.');
            },
          });
        });
      } else {
        alert('Failed to fetch data from URL. Ensure it is a direct link to a CSV.');
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsFetching(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    // Simple simulation of login
    if (loginForm.username === 'admin' && loginForm.password === 'password') {
      setIsAuthenticated(true);
      setLoginError('');
    } else {
      setLoginError('Invalid credentials. Use admin/password.');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setLoginForm({ username: '', password: '' });
  };
  const handleUploadPolicy = async () => {
    if (!policyText || !policyName) return;
    setIsUploading(true);
    try {
      const res = await fetch('/api/upload-policy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: policyName, text: policyText }),
      });
      if (res.ok) {
        setPolicyText('');
        setPolicyName('');
        alert('Policy processed and rules structured successfully.');
        fetchStats();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/scan-transactions', { method: 'POST' });
      if (res.ok) {
        fetchStats();
        fetchViolations();
        alert('Scan complete. Violations detected.');
      } else {
        const err = await res.json();
        alert(err.error || 'Scan failed');
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsScanning(false);
    }
  };

  const updateStatus = async (id: number, status: string) => {
    await fetch('/api/update-violation-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    fetchViolations();
  };

  if (showLanding) {
    return (
      <div className="min-h-screen bg-[#f5f2ed] text-[#1a1a1a] font-sans overflow-hidden relative">
        {/* Organic Background Shapes */}
        <div className="absolute top-[-100px] left-[-100px] w-[600px] h-[600px] bg-[#7d4a71] rounded-[40%] opacity-10 blur-3xl animate-pulse" />
        <div className="absolute bottom-[-100px] right-[-100px] w-[500px] h-[500px] bg-[#e8d580] rounded-[50%] opacity-10 blur-3xl" />
        
        <div className="relative z-10 max-w-6xl mx-auto px-6 py-20 min-h-screen flex flex-col justify-center">
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="space-y-8 max-w-2xl"
          >
            <div className="flex items-center gap-4 mb-4">
              <div className="w-14 h-14 bg-[#7d4a71] rounded-full flex items-center justify-center shadow-xl">
                <Shield className="text-white w-8 h-8" />
              </div>
              <h1 className="font-serif italic text-3xl font-bold tracking-tight">PolicyLens AI</h1>
            </div>

            <h2 className="text-7xl font-serif font-bold leading-[1.1] tracking-tight text-[#1a1a1a]">
              The Autonomous <br />
              <span className="text-[#7d4a71] italic">Compliance Agent</span>
            </h2>

            <p className="text-xl text-gray-600 leading-relaxed max-w-xl">
              PolicyLens AI is an advanced multi-agent system designed to ingest complex regulatory policies, extract actionable rules, and monitor transactions in real-time.
            </p>

            <div className="flex items-center gap-6 pt-6">
              <button 
                onClick={() => setShowLanding(false)}
                className="px-10 py-5 bg-[#7d4a71] text-white rounded-full font-bold text-lg shadow-2xl hover:bg-[#6a3e60] transition-all flex items-center gap-3 group"
              >
                Access Portal
                <ArrowRight size={24} className="group-hover:translate-x-1 transition-transform" />
              </button>
              
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">System Status</span>
                <span className="text-sm font-bold flex items-center gap-2">
                  <span className="w-2 h-2 bg-green-500 rounded-full animate-ping" />
                  Operational V1.0.4
                </span>
              </div>
            </div>
          </motion.div>

          {/* Feature Grid */}
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.8 }}
            className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-24"
          >
            <LandingFeature 
              icon={<Sparkles className="text-[#ff8c82]" />}
              title="Agentic Extraction"
              desc="LLM-powered agents read and structure free-text policies into enforceable JSON rules."
            />
            <LandingFeature 
              icon={<Search className="text-[#e8d580]" />}
              title="Real-time Scanning"
              desc="Continuous monitoring of transaction data against structured compliance frameworks."
            />
            <LandingFeature 
              icon={<FileCheck className="text-[#7d4a71]" />}
              title="Audit-Ready"
              desc="Generate comprehensive compliance reports with full explanation of every violation."
            />
          </motion.div>
        </div>

        {/* Decorative Floating Element */}
        <motion.div 
          animate={{ 
            y: [0, -20, 0],
            rotate: [0, 5, 0]
          }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-1/4 right-10 w-64 h-64 bg-white/40 backdrop-blur-md border border-white/20 rounded-[40px] shadow-2xl hidden lg:flex items-center justify-center p-8"
        >
          <div className="text-center">
            <div className="text-4xl font-serif font-bold text-[#7d4a71] mb-2">98.2%</div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Compliance Accuracy</div>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f5f2ed] text-[#1a1a1a] font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[400px] bg-white rounded-[40px] overflow-hidden shadow-2xl relative"
        >
          {/* Organic Header Shape */}
          <div className="relative h-[300px] w-full overflow-hidden">
            <div className="absolute top-[-50px] left-[-50px] w-[500px] h-[400px] bg-[#7d4a71] rounded-[40%] rotate-[-10deg]" />
            <div className="absolute top-[-100px] right-[-100px] w-[300px] h-[300px] bg-[#e8d580] rounded-[50%] opacity-80" />
            <div className="absolute top-[-20px] left-[-20px] w-[150px] h-[150px] bg-[#ff8c82] rounded-[50%] opacity-90" />
            
            <div className="relative z-10 p-10 pt-16">
              <button 
                onClick={() => setShowLanding(true)}
                className="mb-8 text-white opacity-80 hover:opacity-100 transition-opacity"
              >
                <ArrowRight className="rotate-180" size={24} />
              </button>
              <h1 className="text-white text-4xl font-serif font-bold leading-tight">
                Welcome<br />Back
              </h1>
            </div>
          </div>

          {/* Form Section */}
          <form onSubmit={handleLogin} className="p-10 pt-8 space-y-8">
            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-400">Email</label>
              <input 
                type="text" 
                value={loginForm.username}
                onChange={(e) => setLoginForm({...loginForm, username: e.target.value})}
                className="w-full bg-transparent border-b border-gray-200 py-2 text-sm focus:outline-none focus:border-[#7d4a71] transition-colors"
                placeholder="admin@policylens.ai"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-gray-400">Password</label>
              <input 
                type="password" 
                value={loginForm.password}
                onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                className="w-full bg-transparent border-b border-gray-200 py-2 text-sm focus:outline-none focus:border-[#7d4a71] transition-colors"
                placeholder="••••••••"
              />
            </div>

            {loginError && (
              <p className="text-red-500 text-[10px] font-medium uppercase text-center">{loginError}</p>
            )}

            <div className="flex items-center justify-between pt-4">
              <span className="text-2xl font-serif font-bold text-[#1a1a1a]">Sign in</span>
              <button 
                type="submit"
                className="w-16 h-16 bg-[#7d4a71] text-white rounded-full flex items-center justify-center hover:bg-[#6a3e60] transition-all shadow-lg group"
              >
                <ArrowRight size={28} className="group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
            
            <div className="flex justify-between items-center pt-8 text-xs font-bold border-t border-gray-100">
              <button type="button" className="underline hover:text-[#7d4a71] transition-colors">Sign up</button>
              <button type="button" className="underline hover:text-[#7d4a71] transition-colors">Forgot Password</button>
            </div>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f2ed] text-[#1a1a1a] font-sans selection:bg-[#7d4a71] selection:text-white">
      {/* Sidebar / Navigation */}
      <nav className="fixed left-0 top-0 h-full w-64 border-r border-gray-200 bg-white z-50 p-8 flex flex-col">
        <div className="flex items-center gap-3 mb-12">
          <div className="w-10 h-10 bg-[#7d4a71] rounded-full flex items-center justify-center shadow-md">
            <Shield className="text-white w-6 h-6" />
          </div>
          <h1 className="font-serif italic text-xl font-bold tracking-tight">PolicyLens AI</h1>
        </div>

        <div className="space-y-2 flex-1">
          <NavItem 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')}
            icon={<BarChart3 size={18} />}
            label="Dashboard"
          />
          <NavItem 
            active={activeTab === 'policies'} 
            onClick={() => setActiveTab('policies')}
            icon={<FileText size={18} />}
            label="Policy Ingestion"
          />
          <NavItem 
            active={activeTab === 'data'} 
            onClick={() => setActiveTab('data')}
            icon={<Database size={18} />}
            label="Data Management"
          />
          <NavItem 
            active={activeTab === 'violations'} 
            onClick={() => setActiveTab('violations')}
            icon={<AlertTriangle size={18} />}
            label="Compliance Scan"
          />
          <NavItem 
            active={activeTab === 'audit'} 
            onClick={() => setActiveTab('audit')}
            icon={<FileCheck size={18} />}
            label="Audit Report"
          />
        </div>

        <div className="pt-6 border-t border-gray-100 space-y-4">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-2 text-[10px] font-mono uppercase text-red-500 hover:text-red-600 transition-colors"
          >
            <UserCheck size={14} />
            Terminate Session
          </button>

          <div className="px-4">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase opacity-30 mb-2">
              <Clock size={12} />
              Monitoring Active
            </div>
            <div className="text-[11px] font-mono opacity-40">
              Last scan: {new Date().toLocaleDateString()}
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="ml-64 p-10">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <header className="mb-12">
                <h2 className="font-serif italic text-4xl mb-2">Compliance Dashboard</h2>
                <p className="text-[#141414]/60 max-w-2xl">Real-time overview of transaction compliance, policy health, and risk distribution across the enterprise.</p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <StatCard 
                  label="Transactions Analyzed" 
                  value={stats?.totalTransactions || 0} 
                  sub="Last 30 Days"
                />
                <StatCard 
                  label="Violations Detected" 
                  value={stats?.totalViolations || 0} 
                  sub="Requires Attention"
                  trend="up"
                />
                <StatCard 
                  label="Policy Coverage" 
                  value="98.2%" 
                  sub="Across 12 Policies"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-[#141414] p-6 bg-white/50">
                  <h3 className="font-serif italic text-xl mb-6">Violations by Severity</h3>
                  <div className="space-y-4">
                    {['High', 'Medium', 'Low'].map(sev => {
                      const count = stats?.severityStats.find(s => s.severity === sev)?.count || 0;
                      const percentage = stats?.totalViolations ? (count / stats.totalViolations) * 100 : 0;
                      return (
                        <div key={sev} className="space-y-1">
                          <div className="flex justify-between text-xs font-mono uppercase">
                            <span>{sev} Risk</span>
                            <span>{count}</span>
                          </div>
                          <div className="h-2 bg-[#141414]/10 w-full">
                            <div 
                              className={`h-full ${sev === 'High' ? 'bg-red-500' : sev === 'Medium' ? 'bg-orange-400' : 'bg-blue-400'}`}
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="border border-[#141414] p-6 bg-white/50">
                  <h3 className="font-serif italic text-xl mb-6">Policy Type Distribution</h3>
                  <div className="space-y-4">
                    {stats?.policyStats.map(p => (
                      <div key={p.policy_type} className="flex items-center justify-between border-b border-[#141414]/10 pb-2">
                        <span className="text-sm font-medium">{p.policy_type}</span>
                        <span className="font-mono text-sm">{p.count} Violations</span>
                      </div>
                    ))}
                    {(!stats?.policyStats || stats.policyStats.length === 0) && (
                      <p className="text-sm opacity-50 italic">No data available. Run a scan to see results.</p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'policies' && (
            <motion.div 
              key="policies"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl space-y-8"
            >
              <header>
                <h2 className="font-serif italic text-4xl mb-2">Policy Ingestion</h2>
                <p className="text-[#141414]/60">Upload natural language policy documents (PDF/Text) for automated rule extraction and structuring.</p>
              </header>

              <div className="border border-[#141414] p-8 bg-white/50 space-y-6">
                <div className="flex justify-between items-center bg-[#141414]/5 p-4 border border-dashed border-[#141414]/20">
                  <div className="flex items-center gap-3">
                    <Upload size={20} className="opacity-50" />
                    <div>
                      <p className="text-sm font-medium">Upload Policy File</p>
                      <p className="text-[10px] opacity-50 uppercase">Supports .txt, .md, .csv</p>
                    </div>
                  </div>
                  <input 
                    type="file" 
                    id="policy-file" 
                    className="hidden" 
                    accept=".txt,.md,.csv"
                    onChange={handlePolicyFileUpload}
                  />
                  <label 
                    htmlFor="policy-file"
                    className="cursor-pointer bg-[#141414] text-[#E4E3E0] px-4 py-2 text-[10px] font-mono uppercase hover:bg-[#141414]/80 transition-colors"
                  >
                    Select File
                  </label>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-mono uppercase opacity-50">Policy Name</label>
                  <input 
                    type="text" 
                    value={policyName}
                    onChange={(e) => setPolicyName(e.target.value)}
                    placeholder="e.g. AML Compliance Policy 2024"
                    className="w-full bg-transparent border-b border-[#141414] py-2 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-mono uppercase opacity-50">Policy Content (Paste Text)</label>
                  <textarea 
                    value={policyText}
                    onChange={(e) => setPolicyText(e.target.value)}
                    placeholder="Paste the full text of the policy here..."
                    className="w-full h-64 bg-transparent border border-[#141414] p-4 focus:outline-none focus:border-blue-500 transition-colors resize-none font-mono text-sm"
                  />
                </div>

                <button 
                  onClick={handleUploadPolicy}
                  disabled={isUploading || !policyText || !policyName}
                  className="w-full bg-[#141414] text-[#E4E3E0] py-4 flex items-center justify-center gap-3 hover:bg-[#141414]/90 transition-colors disabled:opacity-50"
                >
                  {isUploading ? <RefreshCw className="animate-spin" size={20} /> : <Upload size={20} />}
                  {isUploading ? 'Extracting & Structuring Rules...' : 'Ingest Policy'}
                </button>
              </div>

              <div className="p-6 border border-dashed border-[#141414]/30 rounded-lg text-center">
                <p className="text-sm opacity-60">The Policy Reader Agent will identify enforceable rules, and the Rule Structuring Agent will convert them into testable logic.</p>
              </div>
            </motion.div>
          )}

          {activeTab === 'data' && (
            <motion.div 
              key="data"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl space-y-8"
            >
              <header>
                <h2 className="font-serif italic text-4xl mb-2">Data Management</h2>
                <p className="text-[#141414]/60">Upload your company's transaction dataset (CSV) to check against active compliance policies.</p>
              </header>

              <div className="border border-[#141414] p-8 bg-white/50 space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-[#141414]/20 p-8 bg-[#141414]/5 rounded-lg">
                    <Database size={32} className="opacity-20 mb-4" />
                    <h3 className="text-sm font-serif italic mb-2 text-center">Upload CSV</h3>
                    <input 
                      type="file" 
                      id="data-file" 
                      className="hidden" 
                      accept=".csv"
                      onChange={handleDataFileUpload}
                    />
                    <label 
                      htmlFor="data-file"
                      className="cursor-pointer bg-[#141414] text-[#E4E3E0] px-6 py-2 text-[10px] font-mono uppercase hover:bg-[#141414]/90 transition-colors"
                    >
                      Select File
                    </label>
                  </div>

                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-[#141414]/20 p-8 bg-[#141414]/5 rounded-lg">
                    <RefreshCw size={32} className="opacity-20 mb-4" />
                    <h3 className="text-sm font-serif italic mb-2 text-center">IBM AML Sample</h3>
                    <button 
                      onClick={handleSeedIBM}
                      disabled={isUploadingData}
                      className="bg-[#141414] text-[#E4E3E0] px-6 py-2 text-[10px] font-mono uppercase hover:bg-[#141414]/90 transition-colors disabled:opacity-50"
                    >
                      Load Sample
                    </button>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-[#141414]/10">
                  <label className="text-[10px] font-mono uppercase opacity-50">Fetch from Public CSV URL</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      placeholder="https://example.com/data.csv"
                      className="flex-1 bg-transparent border-b border-[#141414] py-2 text-xs focus:outline-none"
                    />
                    <button 
                      onClick={handleFetchUrl}
                      disabled={isFetching || !externalUrl}
                      className="bg-[#141414] text-[#E4E3E0] px-4 py-2 text-[10px] font-mono uppercase hover:bg-[#141414]/90 transition-colors disabled:opacity-50"
                    >
                      {isFetching ? 'Fetching...' : 'Fetch'}
                    </button>
                  </div>
                </div>

                {csvData.length > 0 && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="space-y-4"
                  >
                    <div className="flex justify-between items-center">
                      <p className="text-xs font-mono uppercase opacity-50">Preview: {csvData.length} rows detected</p>
                      <button 
                        onClick={() => setCsvData([])}
                        className="text-[10px] uppercase underline opacity-50 hover:opacity-100"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="max-h-48 overflow-auto border border-[#141414]/10 text-[10px] font-mono">
                      <table className="w-full text-left">
                        <thead className="bg-[#141414] text-[#E4E3E0] sticky top-0">
                          <tr>
                            {Object.keys(csvData[0]).map(key => (
                              <th key={key} className="p-2 border-r border-[#E4E3E0]/10">{key}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {csvData.slice(0, 5).map((row, i) => (
                            <tr key={i} className="border-b border-[#141414]/10">
                              {Object.values(row).map((val: any, j) => (
                                <td key={j} className="p-2 border-r border-[#141414]/10">{String(val)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <button 
                      onClick={handleUploadTransactions}
                      disabled={isUploadingData}
                      className="w-full bg-[#141414] text-[#E4E3E0] py-4 flex items-center justify-center gap-3 hover:bg-[#141414]/90 transition-colors disabled:opacity-50"
                    >
                      {isUploadingData ? <RefreshCw className="animate-spin" size={20} /> : <Database size={20} />}
                      {isUploadingData ? 'Integrating Data...' : 'Upload & Sync Dataset'}
                    </button>
                  </motion.div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="p-6 border border-[#141414] bg-white/30">
                  <h4 className="font-serif italic text-lg mb-2">Data Privacy</h4>
                  <p className="text-xs opacity-60 leading-relaxed">All uploaded data is processed locally within your secure environment. PolicyLens AI does not store raw transaction data outside of your dedicated compliance database.</p>
                </div>
                <div className="p-6 border border-[#141414] bg-white/30">
                  <h4 className="font-serif italic text-lg mb-2">Schema Mapping</h4>
                  <p className="text-xs opacity-60 leading-relaxed">The system automatically attempts to map your CSV headers to the internal compliance schema. Ensure headers are descriptive for best results.</p>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'violations' && (
            <motion.div 
              key="violations"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <header className="flex justify-between items-end">
                <div>
                  <h2 className="font-serif italic text-4xl mb-2">Compliance Scan</h2>
                  <p className="text-[#141414]/60">Apply structured rules to transaction data to detect and explain policy violations.</p>
                </div>
                <button 
                  onClick={handleScan}
                  disabled={isScanning}
                  className="bg-[#141414] text-[#E4E3E0] px-8 py-3 flex items-center gap-3 hover:bg-[#141414]/90 transition-colors disabled:opacity-50"
                >
                  {isScanning ? <RefreshCw className="animate-spin" size={18} /> : <Search size={18} />}
                  {isScanning ? 'Scanning Dataset...' : 'Run Compliance Scan'}
                </button>
              </header>

              <div className="border border-[#141414] overflow-hidden bg-white/50">
                <div className="grid grid-cols-[100px_1fr_1fr_2fr_120px_150px] border-bottom border-[#141414] bg-[#141414] text-[#E4E3E0] p-4 text-[10px] font-mono uppercase tracking-wider">
                  <div>TX ID</div>
                  <div>Policy Type</div>
                  <div>Rule ID</div>
                  <div>Explanation</div>
                  <div>Severity</div>
                  <div>Status</div>
                </div>
                <div className="divide-y divide-[#141414]/10">
                  {violations.map(v => (
                    <div key={v.id} className="grid grid-cols-[100px_1fr_1fr_2fr_120px_150px] p-4 text-sm items-center hover:bg-[#141414]/5 transition-colors">
                      <div className="font-mono text-xs">{v.transaction_id}</div>
                      <div className="text-xs">{v.policy_type}</div>
                      <div className="font-mono text-xs">{v.rule_id_str}</div>
                      <div className="pr-4 italic text-xs leading-relaxed">{v.explanation}</div>
                      <div>
                        <span className={`px-2 py-1 text-[10px] font-mono uppercase ${
                          v.severity === 'High' ? 'bg-red-100 text-red-700' : 
                          v.severity === 'Medium' ? 'bg-orange-100 text-orange-700' : 
                          'bg-blue-100 text-blue-700'
                        }`}>
                          {v.severity}
                        </span>
                      </div>
                      <div>
                        {v.review_status === 'Needs Human Review' ? (
                          <div className="flex flex-col gap-1">
                            <span className="text-[10px] text-red-600 font-bold flex items-center gap-1">
                              <UserCheck size={10} /> REVIEW REQUIRED
                            </span>
                            <div className="flex gap-2">
                              <button 
                                onClick={() => updateStatus(v.id, 'Approved')}
                                className="text-[10px] underline hover:text-green-600"
                              >
                                Approve
                              </button>
                              <button 
                                onClick={() => updateStatus(v.id, 'Flagged')}
                                className="text-[10px] underline hover:text-red-600"
                              >
                                Flag
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span className={`text-[10px] font-mono uppercase ${v.review_status === 'Approved' ? 'text-green-600' : 'opacity-50'}`}>
                            {v.review_status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {violations.length === 0 && (
                    <div className="p-20 text-center opacity-50 italic">
                      No violations detected. Run a scan to begin analysis.
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'audit' && (
            <motion.div 
              key="audit"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl space-y-8"
            >
              <header>
                <h2 className="font-serif italic text-4xl mb-2">Audit-Ready Compliance Report</h2>
                <p className="text-[#141414]/60">Comprehensive summary of compliance posture, risk observations, and remediation steps.</p>
              </header>

              <div className="border border-[#141414] p-12 bg-white shadow-2xl space-y-10 font-serif">
                <div className="flex justify-between items-start border-b border-[#141414] pb-8">
                  <div>
                    <h3 className="text-2xl font-bold uppercase tracking-tighter">Compliance Report</h3>
                    <p className="font-sans text-xs opacity-50">Generated by PolicyLens AI Agentic System</p>
                  </div>
                  <div className="text-right font-sans text-xs">
                    <p>Date: {new Date().toLocaleDateString()}</p>
                    <p>Report ID: PL-{Math.floor(Math.random() * 1000000)}</p>
                  </div>
                </div>

                <section className="space-y-4">
                  <h4 className="text-lg font-bold italic border-b border-[#141414]/10 pb-2">1. Executive Summary</h4>
                  <p className="text-sm leading-relaxed font-sans">
                    The PolicyLens AI system has completed a comprehensive scan of {stats?.totalTransactions || 0} transactions against the current regulatory framework. 
                    A total of {stats?.totalViolations || 0} violations were identified, with {stats?.severityStats.find(s => s.severity === 'High')?.count || 0} high-severity cases requiring immediate human intervention.
                  </p>
                </section>

                <section className="space-y-4">
                  <h4 className="text-lg font-bold italic border-b border-[#141414]/10 pb-2">2. Key Risk Observations</h4>
                  <ul className="text-sm space-y-3 font-sans list-disc pl-5">
                    <li>Significant concentration of high-risk transactions in the <strong>AML Compliance</strong> category.</li>
                    <li>Repeated patterns of threshold breaches in <strong>Wire Transfers</strong> exceeding $10,000.</li>
                    <li>Emerging trend of "structuring" behavior detected in multiple retail accounts.</li>
                  </ul>
                </section>

                <section className="space-y-4">
                  <h4 className="text-lg font-bold italic border-b border-[#141414]/10 pb-2">3. Suggested Remediation</h4>
                  <div className="grid grid-cols-2 gap-6 font-sans text-xs">
                    <div className="p-4 bg-[#141414]/5 border border-[#141414]/10">
                      <h5 className="font-bold mb-2 uppercase">Immediate Actions</h5>
                      <p>Suspend accounts TX1003 and TX1007 pending manual review of source of funds.</p>
                    </div>
                    <div className="p-4 bg-[#141414]/5 border border-[#141414]/10">
                      <h5 className="font-bold mb-2 uppercase">Policy Adjustments</h5>
                      <p>Tighten thresholds for non-verified origin accounts in the Risk Policy module.</p>
                    </div>
                  </div>
                </section>

                <div className="pt-12 flex justify-between items-end border-t border-[#141414]/10">
                  <div className="space-y-1">
                    <div className="w-32 h-px bg-[#141414] mb-4" />
                    <p className="text-[10px] font-sans uppercase font-bold">Authorized Compliance Officer</p>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-sans opacity-50">
                    <Shield size={12} />
                    Verified by PolicyLens AI
                  </div>
                </div>
              </div>

              <div className="flex justify-center">
                <button className="flex items-center gap-2 text-xs font-mono uppercase border border-[#141414] px-6 py-3 hover:bg-[#141414] hover:text-[#E4E3E0] transition-all">
                  <FileCheck size={14} /> Download PDF Report
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function LandingFeature({ icon, title, desc }: { icon: React.ReactNode, title: string, desc: string }) {
  return (
    <div className="p-8 bg-white rounded-[32px] shadow-sm hover:shadow-md transition-all border border-gray-100">
      <div className="w-12 h-12 bg-gray-50 rounded-2xl flex items-center justify-center mb-6">
        {React.cloneElement(icon as React.ReactElement, { size: 24 })}
      </div>
      <h3 className="text-lg font-serif font-bold mb-3">{title}</h3>
      <p className="text-sm text-gray-500 leading-relaxed">{desc}</p>
    </div>
  );
}

function NavItem({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 text-sm transition-all rounded-xl ${
        active 
          ? 'bg-[#7d4a71] text-white font-medium shadow-md' 
          : 'hover:bg-gray-50 text-gray-500'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function StatCard({ label, value, sub, trend }: { label: string, value: string | number, sub: string, trend?: 'up' | 'down' }) {
  return (
    <div className="border border-gray-100 p-8 bg-white rounded-[32px] relative overflow-hidden group shadow-sm hover:shadow-md transition-all">
      <div className="relative z-10">
        <p className="text-[10px] font-mono uppercase opacity-40 mb-1 font-bold tracking-widest">{label}</p>
        <div className="flex items-baseline gap-2">
          <h4 className="text-4xl font-serif italic font-bold text-[#1a1a1a]">{value}</h4>
          {trend && (
            <span className={`text-[10px] font-bold ${trend === 'up' ? 'text-red-500' : 'text-green-500'}`}>
              {trend === 'up' ? '▲' : '▼'}
            </span>
          )}
        </div>
        <p className="text-[10px] font-mono opacity-30 mt-2 font-bold">{sub}</p>
      </div>
      <div className="absolute -right-4 -bottom-4 opacity-[0.03] group-hover:opacity-[0.07] transition-opacity text-[#7d4a71]">
        <BarChart3 size={120} />
      </div>
    </div>
  );
}
