import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-line/[0.1] bg-line/[0.06] text-foreground',
        pendiente: 'border-amber-500/25 bg-amber-500/10 text-status-warn',
        revision: 'border-sky-500/25 bg-sky-500/10 text-status-info',
        pagado: 'border-emerald-500/25 bg-emerald-500/10 text-status-success',
        terminado: 'border-violet-500/25 bg-violet-500/10 text-status-violet',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
