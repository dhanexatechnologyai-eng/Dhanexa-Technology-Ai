import React, { useState } from 'react';
import {
  Sparkles,
  Volume2,
  VolumeX,
  Send,
  Languages,
  CheckCircle2,
  ArrowRight,
  BookOpen,
  MessageSquare,
  ArrowUpRight,
  ExternalLink,
  Globe,
  Mic,
  Plus,
  FileText,
  Layers,
  Bot,
  Zap,
  Building2,
  PhoneCall
} from 'lucide-react';
import {
  SupportedLanguage,
  SAMPLE_PROMPTS,
  getShristiResponse,
  ShristiResponse
} from '../utils/shristiAiEngine.ts';

interface ShristiAiShowcaseProps {
  onRequestDemo: () => void;
  onExploreErp: () => void;
}

export const ShristiAiShowcase: React.FC<ShristiAiShowcaseProps> = ({
  onRequestDemo,
  onExploreErp,
}) => {
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>('odia');
  const [inputQuery, setInputQuery] = useState(SAMPLE_PROMPTS[0].prompt);
  const [currentResponse, setCurrentResponse] = useState<ShristiResponse>(
    getShristiResponse(SAMPLE_PROMPTS[0].prompt, 'odia')
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('preset-0');
  const [activeTab, setActiveTab] = useState<'copilot' | 'documents' | 'features'>('copilot');
  const [showQuickTags, setShowQuickTags] = useState(false);
  const [quickInput, setQuickInput] = useState('');

  const copilotPresets = [
    {
      id: 'preset-0',
      title: 'Draft semester attendance & debarment notices in Odia',
      prompt: 'ସେମେଷ୍ଟର ୭୫% କମ୍ ଉପସ୍ଥିତି ଥିବା ଛାତ୍ରମାନଙ୍କ ପାଇଁ ଓଡ଼ିଆରେ ନୋଟିସ୍ ଲେଖନ୍ତୁ।',
      promptsByLang: {
        odia: 'ସେମେଷ୍ଟର ୭୫% କମ୍ ଉପସ୍ଥିତି ଥିବା ଛାତ୍ରମାନଙ୍କ ପାଇଁ ଓଡ଼ିଆରେ ନୋଟିସ୍ ଲେଖନ୍ତୁ।',
        english: 'Draft a semester 75% attendance and debarment warning notice for parents',
        hindi: 'सेमेस्टर 75% से कम उपस्थिति वाले छात्रों के अभिभावकों के लिए नोटिस तैयार करें।',
      },
      lang: 'odia' as SupportedLanguage,
      category: 'Attendance & Compliance'
    },
    {
      id: 'preset-1',
      title: 'Audit biometric check-in logs & flag proxy anomalies',
      prompt: 'Audit college biometric attendance logs for the CS Department and flag proxies',
      promptsByLang: {
        odia: 'CS ବିଭାଗର ବାୟୋମେଟ୍ରିକ୍ ଉପସ୍ଥାନ ଲଗ୍ ଅଡିଟ୍ କରନ୍ତୁ ଏବଂ ନକଲି (Proxy) ଚିହ୍ନଟ କରନ୍ତୁ।',
        english: 'Audit college biometric attendance logs for the CS Department and flag proxies',
        hindi: 'CS विभाग के बायोमेट्रिक उपस्थिति लॉग का ऑडिट करें और प्रॉक्सी प्रयासों की पहचान करें।',
      },
      lang: 'english' as SupportedLanguage,
      category: 'Biometrics & Security'
    },
    {
      id: 'preset-2',
      title: 'Broadcast fee dues & semester notices to parents',
      prompt: 'କଲେଜ ପରୀକ୍ଷା ଫି ଏବଂ ପ୍ରବେଶପତ୍ର ସୂଚନା ଅଭିଭାବକଙ୍କୁ କିପରି ପଠାଯିବ?',
      promptsByLang: {
        odia: 'କଲେଜ ପରୀକ୍ଷା ଫି ଏବଂ ପ୍ରବେଶପତ୍ର ସୂଚନା ଅଭିଭାବକଙ୍କୁ କିପରି ପଠାଯିବ?',
        english: 'How to broadcast semester exam fee dues and admit card notices to parents?',
        hindi: 'अभिभावकों को कॉलेज परीक्षा शुल्क और प्रवेश पत्र की सूचना कैसे भेजें?',
      },
      lang: 'odia' as SupportedLanguage,
      category: 'Finance & SMS'
    }
  ];

  const handleRunQuery = (query: string, lang = selectedLang) => {
    setIsProcessing(true);
    setInputQuery(query);
    setTimeout(() => {
      const resp = getShristiResponse(query, lang);
      setCurrentResponse(resp);
      setIsProcessing(false);
    }, 200);
  };

  const handleLanguageSwitch = (targetLang: SupportedLanguage) => {
    setSelectedLang(targetLang);
    const activePreset = copilotPresets.find((p) => p.id === selectedPresetId);
    const activeQuery = quickInput.trim()
      ? quickInput.trim()
      : activePreset
      ? activePreset.promptsByLang[targetLang]
      : inputQuery || copilotPresets[0].promptsByLang[targetLang];
    handleRunQuery(activeQuery, targetLang);
  };

  const handleSpeak = (text: string) => {
    if (!('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang =
      selectedLang === 'hindi' ? 'hi-IN' : selectedLang === 'odia' ? 'or-IN' : 'en-IN';
    utterance.rate = 0.95;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section id="shristi-ai" className="py-20 bg-slate-900/50 border-y border-slate-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center">
          <div className="flex items-center justify-center flex-wrap gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Pioneering Innovation</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>Developed by Dhanexa Technologies</span>
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            <a
              href="https://shristiai.in"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-2 hover:text-emerald-400 transition-all duration-300 cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/50 rounded-xl"
              title="Tap to visit official Shristi AI website (https://shristiai.in)"
              aria-label="Visit official Shristi AI website at shristiai.in (opens in a new tab)"
            >
              <span className="transition-colors group-hover:text-emerald-400">
                ShristiAI: Odisha’s 1st Multilingual AI Assistant
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 group-hover:bg-emerald-500 group-hover:text-slate-950 transition-all duration-300 shadow-sm align-middle group-hover:scale-105">
                <Globe className="w-3.5 h-3.5" />
                <span>shristiai.in</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </a>
          </h2>

          <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
            Technology should speak the language of the people. ShristiAI bridges the digital divide for 45+ million Odia speakers, empowering students, colleges, businesses, and government initiatives with voice and text AI in native Odia, English, and regional dialects.
          </p>

          {/* Official Shristi AI Platform Direct Link Banner */}
          <div className="mt-5 text-left">
            <a
              href="https://shristiai.in"
              target="_blank"
              rel="noopener noreferrer"
              className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-slate-900 to-indigo-950/40 hover:from-emerald-950/70 hover:via-slate-900 hover:to-indigo-950/70 hover:border-emerald-400/60 transition-all duration-300 shadow-xl shadow-emerald-500/5 hover:shadow-emerald-500/15 active:scale-[0.99] cursor-pointer"
              title="Launch the official Shristi AI platform in a new tab"
            >
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500 flex items-center justify-center text-slate-950 shadow-md shadow-emerald-500/20 shrink-0 group-hover:scale-110 transition-transform duration-300">
                  <Sparkles className="w-5 h-5 text-slate-950" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Official Shristi AI Web Platform
                    </span>
                    <span className="text-[11px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-medium hidden sm:inline">
                      Live Portal
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 group-hover:text-white transition-colors mt-0.5">
                    Tap here to explore live speech-to-text, Odia LLM conversational engine &amp; public releases at{' '}
                    <span className="font-semibold text-emerald-400 underline decoration-emerald-500/40 group-hover:decoration-emerald-400">
                      shristiai.in
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all duration-300 shadow-md shadow-emerald-500/20 group-hover:shadow-emerald-500/30">
                  <span>Visit Official Site</span>
                  <ExternalLink className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>
            </a>
          </div>
        </div>

        {/* Clean, Professional ShristiAI Features & Copilot Showcase */}
        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
          {/* Left Column: Odia & Shristi AI Campus Copilot Presets */}
          <div className="lg:col-span-7 flex flex-col">
            <div
              data-testid="shristi-copilot-card"
              className="relative overflow-hidden h-full flex flex-col rounded-2xl bg-slate-900/95 border border-slate-800/80 hover:border-emerald-500/45 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] p-5 shadow-[0_6px_24px_-10px_rgba(15,23,42,0.16)] hover:shadow-[0_20px_40px_-16px_rgba(15,23,42,0.28)] hover:-translate-y-0.5 transition-all duration-200 text-slate-100 group"
            >
              {/* Precision Top Accent Edge Hairline */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300"
              />
              {/* Subtle Corner Ambient Sheen on Hover */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-emerald-500/[0.07] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              />
              {/* Architectural 4-Corner Edge Brackets */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 w-4 h-4 rounded-tl-2xl border-t-2 border-l-2 border-emerald-500/55 group-hover:border-emerald-400 transition-colors duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 w-4 h-4 rounded-tr-2xl border-t-2 border-r-2 border-emerald-500/55 group-hover:border-emerald-400 transition-colors duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 w-4 h-4 rounded-bl-2xl border-b-2 border-l-2 border-emerald-500/55 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 w-4 h-4 rounded-br-2xl border-b-2 border-r-2 border-emerald-500/55 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all duration-200"
              />

              <div className="relative z-10 flex flex-col flex-1">
                {/* Top Pinned Badge */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
                  <div className="inline-flex items-center gap-1.5 bg-emerald-400 text-slate-950 font-black text-[11px] tracking-wider uppercase px-2.5 py-1 rounded-lg shadow-sm border border-emerald-300">
                    <Sparkles className="w-3 h-3 text-slate-950" />
                    <span>Odia &amp; Shristi AI</span>
                  </div>

                  {/* Fast Language Switcher */}
                  <div className="flex items-center bg-slate-950 p-0.5 rounded-lg text-[11px] font-bold text-slate-400 border border-slate-800">
                    <button
                      type="button"
                      data-testid="shristi-lang-odia"
                      onClick={() => handleLanguageSwitch('odia')}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        selectedLang === 'odia'
                          ? 'bg-emerald-500 text-slate-950 font-black shadow-xs'
                          : 'hover:text-white'
                      }`}
                    >
                      ଓଡ଼ିଆ
                    </button>
                    <button
                      type="button"
                      data-testid="shristi-lang-english"
                      onClick={() => handleLanguageSwitch('english')}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        selectedLang === 'english'
                          ? 'bg-emerald-500 text-slate-950 font-black shadow-xs'
                          : 'hover:text-white'
                      }`}
                    >
                      ENG
                    </button>
                    <button
                      type="button"
                      data-testid="shristi-lang-hindi"
                      onClick={() => handleLanguageSwitch('hindi')}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        selectedLang === 'hindi'
                          ? 'bg-emerald-500 text-slate-950 font-black shadow-xs'
                          : 'hover:text-white'
                      }`}
                    >
                      हिंदी
                    </button>
                  </div>
                </div>

                {/* Subtitle */}
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Select or customize an institutional AI task:
                </div>

                {/* Presets List */}
                <div className="space-y-2 mb-3.5">
                  {copilotPresets.map((preset) => {
                    const isSelected = selectedPresetId === preset.id;
                    const displayPrompt = preset.promptsByLang[selectedLang] || preset.prompt;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`shristi-preset-${preset.id}`}
                        onClick={() => {
                          setSelectedPresetId(preset.id);
                          setQuickInput('');
                          handleRunQuery(preset.promptsByLang[selectedLang] || preset.prompt, selectedLang);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all flex items-start gap-2.5 cursor-pointer group/item ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-950/30 text-white shadow-xs'
                            : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700 hover:bg-slate-950'
                        }`}
                      >
                        <div
                          className={`w-3.5 h-3.5 mt-0.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'border-emerald-400 bg-slate-950'
                              : 'border-slate-600 group-hover/item:border-slate-500'
                          }`}
                        >
                          {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-white leading-snug">
                            {preset.title}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {displayPrompt}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Generated Result Preview Card */}
                <div className="flex-1 flex flex-col p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 pb-2 border-b border-slate-800 mb-2.5">
                    <div className="flex items-center gap-1.5">
                      <Bot className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-semibold text-white">ShristiAI Generated Resolution</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-emerald-400 font-mono font-medium">
                        {currentResponse.latencyMs}ms latency
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSpeak(currentResponse.responseText)}
                        className={`p-1 rounded-md text-xs transition-colors cursor-pointer ${
                          isSpeaking
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                        title={isSpeaking ? 'Stop voice playback' : 'Listen via voice synthesizer'}
                      >
                        {isSpeaking ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3 text-emerald-400" />}
                      </button>
                    </div>
                  </div>

                  <div
                    data-testid="shristi-response-output"
                    className="text-xs leading-relaxed text-slate-200 whitespace-pre-wrap font-sans"
                  >
                    {isProcessing ? (
                      <div className="flex items-center gap-2 text-slate-400 py-1.5">
                        <Sparkles className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                        <span>
                          {selectedLang === 'hindi'
                            ? 'हिंदी में उत्तर तैयार किया जा रहा है...'
                            : selectedLang === 'english'
                            ? 'Generating response in English...'
                            : 'Generating response in native Odia...'}
                        </span>
                      </div>
                    ) : (
                      currentResponse.responseText
                    )}
                  </div>

                  {currentResponse.odiaTranslation && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-800 text-[11px] text-emerald-300">
                      <div className="font-semibold text-emerald-400 mb-0.5 flex items-center gap-1.5">
                        <Languages className="w-3 h-3" />
                        <span>Odia Language Translation (ଓଡ଼ିଆ ଅନୁବାଦ):</span>
                      </div>
                      <p>{currentResponse.odiaTranslation}</p>
                    </div>
                  )}
                </div>

                {/* Interactive Input Form */}
                <div className="mt-3 pt-3 border-t border-slate-800">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const q = quickInput.trim() || inputQuery.trim();
                      if (q) {
                        setSelectedPresetId('');
                        handleRunQuery(q, selectedLang);
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setShowQuickTags(!showQuickTags)}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                        showQuickTags
                          ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-bold'
                          : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800'
                      }`}
                      title="Toggle quick context tags"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>

                    <input
                      type="text"
                      value={quickInput}
                      onChange={(e) => setQuickInput(e.target.value)}
                      placeholder="Type or customize your campus prompt..."
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500 text-xs focus:outline-none focus:border-emerald-500 transition-colors"
                    />

                    <button
                      type="submit"
                      disabled={isProcessing}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>Run</span>
                    </button>
                  </form>

                  {showQuickTags && (
                    <div className="mt-2 flex flex-wrap gap-1.5 p-2 bg-slate-950 rounded-lg border border-slate-800 text-[11px]">
                      <span className="text-slate-400 font-medium self-center mr-1">Insert:</span>
                      {['75% Attendance Warning', 'Biometric Turnstile Audit', 'Fee Dues WhatsApp', 'Scholarships'].map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            const newQ = quickInput ? `${quickInput} (${tag})` : `Query regarding ${tag}`;
                            setQuickInput(newQ);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:border-emerald-500 hover:text-white font-medium text-[10px]"
                        >
                          +{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Mission Pillars & Key Advantages */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-5">
            <div
              data-testid="shristi-matters-card"
              className="relative overflow-hidden flex-1 flex flex-col justify-between p-6 sm:p-7 rounded-2xl bg-gradient-to-br from-indigo-950/40 via-slate-950 to-slate-900/60 border border-indigo-900/40 hover:border-indigo-500/50 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_24px_-10px_rgba(15,23,42,0.16)] hover:shadow-[0_20px_40px_-16px_rgba(15,23,42,0.28)] hover:-translate-y-0.5 transition-all duration-200 group"
            >
              {/* Precision Top Accent Edge Hairline */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-indigo-400 to-transparent opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300"
              />
              {/* Subtle Corner Ambient Sheen on Hover */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-indigo-500/[0.08] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              />
              {/* Architectural 4-Corner Edge Brackets */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 w-4 h-4 rounded-tl-2xl border-t-2 border-l-2 border-indigo-500/55 group-hover:border-indigo-400 transition-colors duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 w-4 h-4 rounded-tr-2xl border-t-2 border-r-2 border-indigo-500/55 group-hover:border-indigo-400 transition-colors duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 w-4 h-4 rounded-bl-2xl border-b-2 border-l-2 border-indigo-500/55 group-hover:border-indigo-400 opacity-55 group-hover:opacity-100 transition-all duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 w-4 h-4 rounded-br-2xl border-b-2 border-r-2 border-indigo-500/55 group-hover:border-indigo-400 opacity-55 group-hover:opacity-100 transition-all duration-200"
              />

              <div className="relative z-10">
                <h4 className="text-base font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-indigo-400" />
                  <span>Why ShristiAI Matters for Odisha</span>
                </h4>
                <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                  Pioneering conversational intelligence fine-tuned on regional dialects, authentic grammar, and state administrative datasets.
                </p>

                <ul className="mt-5 space-y-3.5 text-xs text-slate-300 leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-white">Preserves Odia Language &amp; Culture:</strong> High-precision LLM fine-tuning on regional literature, poetry, and state educational curriculum.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-white">Empowers Non-English Speakers:</strong> Bridges communication barriers for students, rural parents, and educators without English prerequisites.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-white">Integrated Campus Automation:</strong> Synchronized with Dhanexa College ERP for instant multilingual WhatsApp attendance and debarment alerts.
                    </span>
                  </li>
                </ul>
              </div>

              {/* Action Buttons */}
              <div className="relative z-10 mt-6 pt-5 border-t border-slate-800 flex flex-col sm:flex-row gap-2.5">
                <button
                  onClick={onRequestDemo}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-emerald-500/20 cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Deploy for Campus</span>
                </button>

                <a
                  href="https://shristiai.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2.5 px-3 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>shristiai.in</span>
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                </a>
              </div>
            </div>

            {/* Language Coverage Metric */}
            <div
              data-testid="shristi-dialect-card"
              className="relative overflow-hidden p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 hover:border-emerald-500/45 ring-1 ring-inset ring-slate-900/5 dark:ring-white/[0.04] shadow-[0_6px_24px_-10px_rgba(15,23,42,0.16)] hover:shadow-[0_18px_36px_-16px_rgba(15,23,42,0.26)] hover:-translate-y-0.5 transition-all duration-200 flex items-center justify-between group"
            >
              {/* Precision Top Accent Edge Hairline */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-8 top-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent opacity-80 group-hover:inset-x-3 group-hover:opacity-100 transition-all duration-300"
              />
              {/* Subtle Corner Ambient Sheen on Hover */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-emerald-500/[0.08] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"
              />
              {/* Architectural 4-Corner Edge Brackets */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 rounded-tl-2xl border-t-2 border-l-2 border-emerald-500/55 group-hover:border-emerald-400 transition-colors duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-2xl border-t-2 border-r-2 border-emerald-500/55 group-hover:border-emerald-400 transition-colors duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 rounded-bl-2xl border-b-2 border-l-2 border-emerald-500/55 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all duration-200"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 rounded-br-2xl border-b-2 border-r-2 border-emerald-500/55 group-hover:border-emerald-400 opacity-55 group-hover:opacity-100 transition-all duration-200"
              />

              <div className="relative z-10">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Dialect Coverage</div>
                <div className="text-lg font-bold text-white mt-0.5">Coastal, Western &amp; Southern Odia</div>
                <div className="text-[11px] text-emerald-400 font-medium">Bilingual English-Odia code-switching supported</div>
              </div>
              <div className="relative z-10 w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 group-hover:border-emerald-400/60 flex items-center justify-center text-emerald-400 font-black transition-colors duration-200">
                ଓ
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
