import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FolderOpen,
  LayoutDashboard,
  Plus,
  Search,
  Settings,
  Timer,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ClientAvatar } from '@/components/ClientAvatar'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { cn } from '@/lib/utils'
import type { ClientInfo } from '@/types/workspace'

export type ActiveSection = 'home' | 'client' | 'pomodoro' | 'settings'

interface SidebarProps {
  clients: ClientInfo[]
  selectedClient: string | null
  activeSection: ActiveSection
  onSelectHome: () => void
  onSelectClient: (folderName: string) => void
  onSelectPomodoro: () => void
  onSelectSettings: () => void
  onCreateClientClick: () => void
  onOpenClientFolder: (client: ClientInfo) => void
  onRequestDeleteClient: (client: ClientInfo) => void
  pomodoroRunning: boolean
  pomodoroTimeText: string
}

export function Sidebar({
  clients,
  selectedClient,
  activeSection,
  onSelectHome,
  onSelectClient,
  onSelectPomodoro,
  onSelectSettings,
  onCreateClientClick,
  onOpenClientFolder,
  onRequestDeleteClient,
  pomodoroRunning,
  pomodoroTimeText,
}: SidebarProps) {
  const [search, setSearch] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      searchInput.current?.focus()
      searchInput.current?.select()
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [])

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      (c) => c.displayName.toLowerCase().includes(q) || c.folderName.toLowerCase().includes(q)
    )
  }, [clients, search])

  return (
    <aside aria-label="Navegación de Kono Workspace" className="flex h-full w-[232px] shrink-0 flex-col border-r border-white/[0.08] bg-inset xl:w-[248px]">
      {/* Primary Navigation */}
      <nav aria-label="Principal" className="space-y-1 px-3 py-4">
        <button
          onClick={onSelectHome}
          aria-current={activeSection === 'home' ? 'page' : undefined}
          className={cn(
            'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-ring',
            activeSection === 'home'
              ? 'bg-primary/10 text-primary'
              : 'text-soft hover:bg-white/[0.04] hover:text-foreground'
          )}
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>Inicio</span>
        </button>

        <button
          onClick={onSelectPomodoro}
          aria-current={activeSection === 'pomodoro' ? 'page' : undefined}
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-ring',
            activeSection === 'pomodoro'
              ? 'bg-primary/10 text-primary'
              : 'text-soft hover:bg-white/[0.04] hover:text-foreground'
          )}
        >
          <span className="flex items-center gap-2.5">
            <Timer className="h-4 w-4" />
            <span>Pomodoro</span>
          </span>
          {pomodoroRunning && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400">
              {pomodoroTimeText}
            </span>
          )}
        </button>

        <button
          onClick={onSelectSettings}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          className={cn(
            'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-ring',
            activeSection === 'settings'
              ? 'bg-primary/10 text-primary'
              : 'text-soft hover:bg-white/[0.04] hover:text-foreground'
          )}
        >
          <Settings className="h-4 w-4" />
          <span>Ajustes</span>
        </button>
      </nav>

      <div className="mx-2.5 h-px bg-white/[0.06]" />

      {/* Clients Header + Search + Create */}
      <div className="space-y-2.5 px-3 pb-3 pt-4">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-semibold text-soft">
            Clientes <span className="ml-1 font-normal text-dim">{clients.length}</span>
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1.5 text-[11px] text-soft hover:text-foreground"
            onClick={onCreateClientClick}
            title="Crear nuevo cliente"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo
          </Button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dim" />
          <Input
            ref={searchInput}
            aria-label="Buscar clientes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente..."
            className="h-9 bg-canvas pl-8 pr-12 text-xs"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/10 px-1 text-[9px] text-dim">Ctrl K</kbd>
        </div>
      </div>

      {/* Clients List */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {filteredClients.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-dim">
            {clients.length === 0 ? 'No hay clientes todavía' : 'Sin coincidencias'}
          </div>
        ) : (
          <div className="space-y-0.5">
            {filteredClients.map((client) => {
              const isSelected = activeSection === 'client' && selectedClient === client.folderName
              return (
                <ContextMenu key={client.folderName}>
                  <ContextMenuTrigger asChild>
                    <button
                      onClick={() => onSelectClient(client.folderName)}
                      aria-current={isSelected ? 'page' : undefined}
                      className={cn(
                        'group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors focus-visible:outline focus-visible:outline-ring',
                        isSelected
                          ? 'bg-primary/10 text-foreground ring-1 ring-inset ring-primary/20'
                          : 'text-soft hover:bg-white/[0.04] hover:text-foreground'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <ClientAvatar name={client.displayName} url={client.avatarUrl} className="h-7 w-7 rounded-lg text-[11px]" />
                        <span className="truncate font-medium">{client.displayName}</span>
                      </span>
                      {client.pendingCount > 0 && (
                        <span
                          className={cn(
                            'ml-2 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                            isSelected
                              ? 'bg-primary/15 text-primary'
                              : 'bg-white/[0.06] text-soft'
                          )}
                        >
                          {client.pendingCount}
                        </span>
                      )}
                    </button>
                  </ContextMenuTrigger>

                  <ContextMenuContent>
                    <ContextMenuItem onClick={() => onOpenClientFolder(client)}>
                      <FolderOpen className="h-3.5 w-3.5 text-soft" />
                      Abrir en Explorador
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem destructive onClick={() => onRequestDeleteClient(client)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar cliente
                    </ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              )
            })}
          </div>
        )}
      </div>

    </aside>
  )
}
