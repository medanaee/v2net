import React, { useState } from 'react';
import { readText, writeText } from '@tauri-apps/plugin-clipboard-manager';
import { useTranslation } from 'react-i18next';
import {
  HelpCircle,
  XCircle,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Trash2,
  RotateCcw,
  Search,
  Globe2,
  ChevronDown,
  QrCode,
} from 'lucide-react';
import { useConfigStore } from '../store/useConfigStore';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from './ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './ui/alert-dialog';
import { SITE_CATALOG } from '../lib/siteCatalog';

interface GroupTabsProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

export const GroupTabs: React.FC<GroupTabsProps> = ({ searchQuery, setSearchQuery }) => {
  const { t } = useTranslation();
  const {
    configs,
    activeGroupId,
    activeTab,
    setActiveTab,
    selectedConfigIds,
    addConfigsFromTextOrUrl,
    deleteSelectedConfigs,
    resetSelectedResults,
    isGroupSubscription,
    siteFilterIds,
    toggleSiteFilter,
    setSiteFilterIds,
    setIsScanQrOpen,
  } = useConfigStore();

  const [notification, setNotification] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 2500);
  };

  const groupConfigs = configs.filter((c) => c.groupId === activeGroupId);
  const isSubscription = isGroupSubscription(activeGroupId);

  const untestedCount = groupConfigs.filter((c) => c.status === 'untested').length;
  const disconnectedCount = groupConfigs.filter((c) => c.status === 'disconnected').length;
  const workingCount = groupConfigs.filter((c) => c.status === 'working').length;

  const handlePaste = async () => {
    try {
      const text = await readText();
      if (!text) return;
      const { addedConfigs, addedGroups } = await addConfigsFromTextOrUrl(text);
      if (addedGroups > 0 && addedConfigs > 0) {
        showToast(`${addedConfigs} ${t('configsPastedSuccess')} • ${addedGroups} ${t('subGroupsAddedSuccess')}`);
      } else if (addedGroups > 0) {
        showToast(`${addedGroups} ${t('subGroupsAddedSuccess')}`);
      } else if (isSubscription) {
        showToast(t('subscriptionLocked'));
      } else {
        showToast(`${addedConfigs} ${t('configsPastedSuccess')}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopySelected = async () => {
    const selectedSet = new Set(selectedConfigIds);
    const selectedItems = groupConfigs.filter((c) => selectedSet.has(c.id));
    if (selectedItems.length === 0) {
      showToast(t('noConfigSelected'));
      return;
    }

    const rawText = selectedItems.map((c) => c.raw).join('\n');
    await writeText(rawText);
    showToast(`${selectedItems.length} ${t('configsCopiedSuccess')}`);
  };

  return (
    <div className="h-11 border-b flex items-center justify-between px-2 sm:px-3 bg-transparent border-border/50 text-xs shrink-0 gap-1.5 sm:gap-2 overflow-x-hidden min-w-0">
      {/* 3 Tabs */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => setActiveTab('untested')}
          title={t('untested')}
          className={`h-8 px-2 sm:px-2.5 flex items-center gap-1.5 font-medium rounded-md border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'untested'
              ? 'border-blue-500 text-blue-500 bg-muted'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden lg:inline">{t('untested')}</span>
          <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-slate-500/20 text-muted-foreground font-bold shrink-0">
            {untestedCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('disconnected')}
          title={t('disconnected')}
          className={`h-8 px-2 sm:px-2.5 flex items-center gap-1.5 font-medium rounded-md border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'disconnected'
              ? 'border-red-500 text-red-500 bg-muted'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
          <span className="hidden lg:inline">{t('disconnected')}</span>
          <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-red-500/20 text-red-500 font-bold shrink-0">
            {disconnectedCount}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('working')}
          title={t('working')}
          className={`h-8 px-2 sm:px-2.5 flex items-center gap-1.5 font-medium rounded-md border-b-2 transition-colors cursor-pointer shrink-0 ${
            activeTab === 'working'
              ? 'border-emerald-500 text-emerald-500 bg-muted'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span className="hidden lg:inline">{t('working')}</span>
          <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-emerald-500/20 text-emerald-500 font-bold shrink-0">
            {workingCount}
          </span>
        </button>
      </div>

      {/* Controls & Search */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 min-w-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              title={t('filterBySites')}
              className={`h-7 gap-1 px-2 text-[11px] shrink-0 ${
                siteFilterIds.length > 0
                  ? 'border-sky-500/50 text-sky-600 dark:text-sky-400'
                  : ''
              }`}
            >
              <Globe2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">{t('filterBySites')}</span>
              {siteFilterIds.length > 0 && (
                <span className="rounded-full bg-sky-500/15 px-1.5 text-[10px] font-bold shrink-0">
                  {siteFilterIds.length}
                </span>
              )}
              <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
              {t('filterBySitesDesc')}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {SITE_CATALOG.map((site) => {
              const Icon = site.Icon;
              const checked = siteFilterIds.includes(site.id);
              return (
                <DropdownMenuCheckboxItem
                  key={site.id}
                  checked={checked}
                  onCheckedChange={() => toggleSiteFilter(site.id)}
                  onSelect={(e) => e.preventDefault()}
                  className="gap-2 text-xs"
                >
                  <Icon className={`size-3.5 ${site.colorClass || 'text-sky-500'}`} />
                  {t(site.nameKey)}
                </DropdownMenuCheckboxItem>
              );
            })}
            {siteFilterIds.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-xs text-muted-foreground"
                  onSelect={() => setSiteFilterIds([])}
                >
                  {t('clearSiteFilter')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="relative w-20 sm:w-28 md:w-32 lg:w-40 min-w-[55px] shrink transition-all">
          <input
            type="text"
            placeholder={t('searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-card/50 border border-border/50 text-foreground rounded px-2 py-1 outline-none focus:border-primary transition-colors h-7 w-full rtl:pl-7 rtl:pr-2 ltr:pr-7 ltr:pl-2 text-[11px]"
          />
          <Search className="w-3.5 h-3.5 absolute rtl:left-2 ltr:right-2 top-1/2 -translate-y-1/2 text-muted-foreground/70 pointer-events-none" />
        </div>

        <div className="h-4 w-[1px] bg-border shrink-0" />

        {!isSubscription && (
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsScanQrOpen(true)}
              title={t('scanQr')}
              className="h-7 gap-1 px-2 shrink-0"
            >
              <QrCode className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="hidden md:inline">{t('scanQr')}</span>
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handlePaste}
              title={t('paste')}
              className="h-7 gap-1 px-2 shrink-0"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="hidden md:inline">{t('paste')}</span>
            </Button>
          </>
        )}

        <Button
          variant="secondary"
          size="sm"
          onClick={handleCopySelected}
          disabled={selectedConfigIds.length === 0}
          title={`${t('copy')} (${selectedConfigIds.length})`}
          className="h-7 gap-1 px-2 shrink-0"
        >
          <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="hidden md:inline">{t('copy')}</span>
          <span className="text-[10px] font-bold">({selectedConfigIds.length})</span>
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            resetSelectedResults();
            showToast(t('resetToast'));
          }}
          disabled={selectedConfigIds.length === 0}
          title={t('resetResults')}
          className="h-7 gap-1 px-2 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="hidden xl:inline">{t('resetResults')}</span>
        </Button>

        {!isSubscription && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="destructive"
                size="sm"
                disabled={selectedConfigIds.length === 0}
                title={t('delete')}
                className="h-7 gap-1 px-2 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">{t('delete')}</span>
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('deleteConfigsTitle')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('confirmDeleteConfigs', { count: selectedConfigIds.length })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={deleteSelectedConfigs}
                  className="bg-red-600 text-white hover:bg-red-700"
                >
                  {t('delete')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      {notification && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs px-3 py-1.5 rounded shadow-lg border border-slate-700 z-50 animate-fade-in">
          {notification}
        </div>
      )}
    </div>
  );
};
