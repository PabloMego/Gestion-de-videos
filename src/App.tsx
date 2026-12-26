import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Toaster, toast } from 'sonner'
import { TitleBar } from '@/components/TitleBar'
import { Sidebar, type ActiveSection } from '@/components/Sidebar'
import { HomeView } from '@/components/views/HomeView'
import { ClientView } from '@/components/views/ClientView'
import { PomodoroView } from '@/components/views/PomodoroView'
import { SettingsView } from '@/components/views/SettingsView'
import { CreateClientDialog } from '@/components/modals/CreateClientDialog'
import { ProjectContentDialog } from '@/components/modals/ProjectContentDialog'
import { ReferencesDialog } from '@/components/modals/ReferencesDialog'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { usePomodoro } from '@/hooks/usePomodoro'
import type { ClientInfo, GlobalSummaryItem } from '@/types/workspace'
import type { ClientSetup } from '../electron/types'

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    try { return localStorage.getItem('kono.theme') === 'dark' } catch { return false }
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode)
    try { localStorage.setItem('kono.theme', darkMode ? 'dark' : 'light') } catch { /* preference is optional */ }
  }, [darkMode])
  const [section, setSection] = useState<ActiveSection>('home')
  const [clients, setClients] = useState<ClientInfo[]>([])
  const [selectedClientFolder, setSelectedClientFolder] = useState<string | null>(null)
  const [requestedProjectFolder, setRequestedProjectFolder] = useState<string | null>(null)
  const mainContent = useRef<HTMLElement>(null)
  useEffect(() => {
    mainContent.current?.scrollTo({ top: 0 })
  }, [section, selectedClientFolder, requestedProjectFolder])
  const [summaryItems, setSummaryItems] = useState<GlobalSummaryItem[]>([])
  const [loadingHome, setLoadingHome] = useState(true)
  const [refreshToken, setRefreshToken] = useState(0)

  const [createClientOpen, setCreateClientOpen] = useState(false)
  const [clientToDelete, setClientToDelete] = useState<ClientInfo | null>(null)
  const [deletingClient, setDeletingClient] = useState(false)

  const [homeContentModal, setHomeContentModal] = useState<GlobalSummaryItem | null>(null)
  const [homeRefsModal, setHomeRefsModal] = useState<GlobalSummaryItem | null>(null)

  const pomodoro = usePomodoro()

  const loadWorkspace = useCallback(async () => {
    try {
      const [clientsList, summaryList] = await Promise.all([
        window.konoApi.listClients(),
        window.konoApi.getGlobalSummary(),
      ])
      setClients(clientsList)
      setSummaryItems(summaryList)
    } catch {
      toast.error('Error al cargar el espacio de trabajo.')
    } finally {
      setLoadingHome(false)
    }
  }, [])

  useEffect(() => {
    loadWorkspace()
    const unsub = window.konoApi.onWorkspaceChanged(() => {
      loadWorkspace()
      setRefreshToken((t) => t + 1)
    })
    return unsub
  }, [loadWorkspace])

  const handleSelectClient = (folderName: string) => {
    setRequestedProjectFolder(null)
    setSelectedClientFolder(folderName)
    setSection('client')
  }

  const handleCreateClient = async (name: string, setup: ClientSetup) => {
    const created = await window.konoApi.createClient(name, setup)
    toast.success(`Cliente "${created.folderName}" creado.`)
    await loadWorkspace()
    handleSelectClient(created.folderName)
  }

  const handleDeleteClientConfirm = async () => {
    if (!clientToDelete) return
    setDeletingClient(true)
    try {
      await window.konoApi.deleteClient(clientToDelete.folderName)
      toast.success(`Cliente "${clientToDelete.folderName}" eliminado.`)
      if (selectedClientFolder === clientToDelete.folderName) {
        setSelectedClientFolder(null)
        setSection('home')
      }
      setClientToDelete(null)
      await loadWorkspace()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el cliente.')
    } finally {
      setDeletingClient(false)
    }
  }

  const activeClient = clients.find((c) => c.folderName === selectedClientFolder) || null

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-canvas text-foreground">
      <TitleBar darkMode={darkMode} onToggleTheme={() => setDarkMode(v => !v)} />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          clients={clients}
          selectedClient={selectedClientFolder}
          activeSection={section}
          onSelectHome={() => {
            setSection('home')
            setSelectedClientFolder(null)
            loadWorkspace()
          }}
          onSelectClient={handleSelectClient}
          onSelectPomodoro={() => setSection('pomodoro')}
          onSelectSettings={() => setSection('settings')}
          onCreateClientClick={() => setCreateClientOpen(true)}
          onOpenClientFolder={(c) => window.konoApi.openInExplorer(c.path)}
          onRequestDeleteClient={(c) => setClientToDelete(c)}
          pomodoroRunning={pomodoro.isRunning}
          pomodoroTimeText={pomodoro.formattedTime}
        />

        <main ref={mainContent} className="relative min-w-0 flex-1 overflow-y-auto bg-canvas">
          <AnimatePresence mode="wait">
            {section === 'home' && (
              <motion.div
                key="home"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <HomeView
                  clients={clients}
                  summaryItems={summaryItems}
                  loading={loadingHome}
                  onCreateClient={() => setCreateClientOpen(true)}
                  onOpenProject={(item) => {
                    handleSelectClient(item.clientFolder)
                    setRequestedProjectFolder(item.projectFolder)
                  }}
                  onOpenProjectContent={(item) => setHomeContentModal(item)}
                />
              </motion.div>
            )}

            {section === 'client' && activeClient && (
              <motion.div
                key={`client-${activeClient.folderName}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <ClientView
                  client={activeClient}
                  requestedProjectFolder={requestedProjectFolder}
                  onClearRequestedProject={() => setRequestedProjectFolder(null)}
                  refreshToken={refreshToken}
                  onWorkspaceMutated={() => {
                    loadWorkspace()
                    setRefreshToken((t) => t + 1)
                  }}
                  onClientRenamed={async (newFolderName) => {
                    await loadWorkspace()
                    setSelectedClientFolder(newFolderName)
                    setRefreshToken((t) => t + 1)
                  }}
                  onRequestDeleteClient={(c) => setClientToDelete(c)}
                />
              </motion.div>
            )}

            {section === 'pomodoro' && (
              <motion.div
                key="pomodoro"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <PomodoroView
                  mode={pomodoro.mode}
                  formattedTime={pomodoro.formattedTime}
                  progressPercent={pomodoro.progressPercent}
                  isRunning={pomodoro.isRunning}
                  stats={pomodoro.stats}
                  onStart={pomodoro.start}
                  onPause={pomodoro.pause}
                  onReset={pomodoro.reset}
                  onChangeMode={pomodoro.changeMode}
                  onResetStats={pomodoro.resetStats}
                />
              </motion.div>
            )}

            {section === 'settings' && (
              <motion.div
                key="settings"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                <SettingsView
                  onRootChanged={() => {
                    setSelectedClientFolder(null)
                    loadWorkspace()
                    setRefreshToken((t) => t + 1)
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>

      <CreateClientDialog
        open={createClientOpen}
        onOpenChange={setCreateClientOpen}
        onCreate={handleCreateClient}
      />

      <ConfirmDialog
        open={Boolean(clientToDelete)}
        onOpenChange={(o) => !o && setClientToDelete(null)}
        title="Eliminar cliente"
        description={`¿Estás seguro de que quieres eliminar a "${clientToDelete?.folderName}"? Se borrarán todas sus carpetas, vídeos, notas y referencias. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar cliente"
        destructive
        loading={deletingClient}
        onConfirm={handleDeleteClientConfirm}
      />

      {homeContentModal && (
        <ProjectContentDialog
          open={Boolean(homeContentModal)}
          onOpenChange={(o) => !o && setHomeContentModal(null)}
          projectPath={homeContentModal.projectPath}
          projectName={homeContentModal.projectFolder}
          refreshToken={refreshToken}
          onOpenReferences={() => {
            const target = homeContentModal
            setHomeContentModal(null)
            setHomeRefsModal(target)
          }}
        />
      )}

      {homeRefsModal && (
        <ReferencesDialog
          open={Boolean(homeRefsModal)}
          onOpenChange={(o) => !o && setHomeRefsModal(null)}
          projectPath={homeRefsModal.projectPath}
          projectName={homeRefsModal.projectFolder}
        />
      )}

      <Toaster
        theme={darkMode ? "dark" : "light"}
        position="bottom-right"
        toastOptions={{
          style: {
            background: 'hsl(var(--surface))',
            border: '1px solid hsl(var(--border))',
            color: 'hsl(var(--foreground))',
            fontSize: '12px',
          },
        }}
      />
    </div>
  )
}
