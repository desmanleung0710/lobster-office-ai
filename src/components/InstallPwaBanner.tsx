import React, { useEffect, useState } from 'react';
import { Download, MonitorSmartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const InstallPwaBanner: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled || dismissed) return null;

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const res = await deferredPrompt.userChoice;
      if (res.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      setShowGuide((v) => !v);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={triggerInstall}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold transition-colors"
          title="安裝成 Windows 電腦 App 或 Android 手機 App"
        >
          {deferredPrompt ? <Download className="w-3.5 h-3.5" /> : <MonitorSmartphone className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">安裝 App</span>
        </button>
      </div>

      {showGuide && (
        <div className="absolute right-0 mt-2 w-72 sm:w-80 p-3.5 rounded-xl bg-slate-900 border border-purple-400/40 shadow-2xl z-50 text-xs text-slate-200 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-300">📱💻 雙端安裝成獨立 App</span>
            <button
              type="button"
              onClick={() => {
                setShowGuide(false);
                setDismissed(false);
              }}
              className="p-0.5 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-2 rounded-lg bg-slate-800/80 space-y-1">
            <div className="font-semibold text-sky-300">💻 Windows 電腦（Chrome / Edge）</div>
            <p className="text-slate-300 leading-relaxed">
              點擊瀏覽器網址列最右側的「安裝應用程式」圖示，即可固定到 Windows 桌面與工作列，像原生軟體一樣獨立視窗開啟。
            </p>
          </div>
          <div className="p-2 rounded-lg bg-slate-800/80 space-y-1">
            <div className="font-semibold text-emerald-300">📱 Android 手機（Chrome）</div>
            <p className="text-slate-300 leading-relaxed">
              點擊右上角「⋮」選單 → 選擇「安裝應用程式」或「新增至主畫面」，手機桌面就會出現像素龍蝦 App 圖示！
            </p>
          </div>
          <p className="text-[11px] text-slate-400">
            提示：部署到 Firebase HTTPS 網址後，瀏覽器也會自動啟用一鍵安裝按鈕。
          </p>
        </div>
      )}
    </div>
  );
};
