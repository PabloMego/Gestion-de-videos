import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ReferencesGrid } from '@/components/ReferencesGrid'

interface ReferencesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectPath: string
  projectName: string
}

export function ReferencesDialog({
  open,
  onOpenChange,
  projectPath,
  projectName,
}: ReferencesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Referencias del proyecto</DialogTitle>
          <DialogDescription>{projectName}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-1">
          {open && (
            <ReferencesGrid
              targetDir={projectPath}
              emptyMessage="No hay referencias para este proyecto"
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
