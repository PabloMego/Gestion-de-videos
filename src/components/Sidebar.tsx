import { useMemo, useState } from 'react'
import {
  FolderOpen,
  Home,
  Plus,
  Search,
  Settings,
  Timer,
  Trash2,
  User,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      (c) => c.displayName.toLowerCase().includes(q) || c.folderName.toLowerCase().includes(q)
    )
  }, [clients, search])

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-white/[0.06] bg-[#111215]">
      {/* Primary Navigation */}
      <div className="space-y-0.5 p-2.5">
        <button
          onClick={onSelectHome}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
            activeSection === 'home'
              ? 'bg-white/[0.08] text-[#EDEDEF]'
              : 'text-[#9BA1A6] hover:bg-white/[0.04] hover:text-[#EDEDEF]'
          )}
        >
          <Home className="h-3.5 w-3.5" />
          <span>Inicio</span>
        </button>

        <button
          onClick={onSelectPomodoro}
          className={cn(
            'flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
            activeSection === 'pomodoro'
              ? 'bg-white/[0.08] text-[#EDEDEF]'
              : 'text-[#9BA1A6] hover:bg-white/[0.04] hover:text-[#EDEDEF]'
          )}
        >
          <span className="flex items-center gap-2.5">
            <Timer className="h-3.5 w-3.5" />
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
          className={cn(
            'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
            activeSection === 'settings'
              ? 'bg-white/[0.08] text-[#EDEDEF]'
              : 'text-[#9BA1A6] hover:bg-white/[0.04] hover:text-[#EDEDEF]'
          )}
        >
          <Settings className="h-3.5 w-3.5" />
          <span>Ajustes</span>
        </button>
      </div>

      <div className="mx-2.5 h-px bg-white/[0.06]" />

      {/* Clients Header + Search + Create */}
      <div className="space-y-2 p-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Clientes ({clients.length})
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1.5 text-[11px] text-[#9BA1A6] hover:text-[#EDEDEF]"
            onClick={onCreateClientClick}
            title="Crear nuevo cliente"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo
          </Button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6B7280]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente..."
            className="h-7 pl-8 text-xs"
          />
        </div>
      </div>

      {/* Clients List */}
      <div className="flex-1 overflow-y-auto px-2 pb-2">
        {filteredClients.length === 0 ? (
          <div className="px-2 py-8 text-center text-xs text-[#6B7280]">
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
                      className={cn(
                        'group flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors',
                        isSelected
                          ? 'bg-blue-600/15 text-[#EDEDEF] ring-1 ring-inset ring-blue-500/30'
                          : 'text-[#9BA1A6] hover:bg-white/[0.04] hover:text-[#EDEDEF]'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <User
                          className={cn(
                            'h-3.5 w-3.5 shrink-0',
                            isSelected ? 'text-blue-400' : 'text-[#6B7280] group-hover:text-[#9BA1A6]'
                          )}
                        />
                        <span className="truncate font-medium">{client.folderName}</span>
                      </span>
                      {client.pendingCount > 0 && (
                        <span
                          className={cn(
                            'ml-2 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                            isSelected
                              ? 'bg-blue-500/20 text-blue-300'
                              : 'bg-white/[0.06] text-[#9BA1A6]'
                          )}
                        >
                          {client.pendingCount}
                        </span>
                      )}
                    </button>
                  </ContextMenuTrigger>

                  <ContextMenuContent>
                    <ContextMenuItem onClick={() => onOpenClientFolder(client)}>
                      <FolderOpen className="h-3.5 w-3.5 text-[#9BA1A6]" />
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

      {/* Footer Quick Action */}
      <div className="border-t border-white/[0.06] p-2.5">
        <Button onClick={onCreateClientClick} className="w-full justify-center" size="sm">
          <Plus className="h-3.5 w-3.5" />
          Crear cliente
        </Button>
      </div>
    </aside>
  )
}
