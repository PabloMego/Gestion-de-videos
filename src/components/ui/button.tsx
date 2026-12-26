import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        secondary: 'bg-line/[0.06] text-foreground border border-line/[0.08] hover:bg-line/[0.1]',
        ghost: 'text-soft hover:bg-line/[0.06] hover:text-foreground',
        destructive: 'bg-red-500/15 text-status-danger border border-red-500/25 hover:bg-red-500/25',
        outline: 'border border-line/[0.1] bg-transparent text-foreground hover:bg-line/[0.05]',
        youtube: 'border border-red-400/20 bg-red-400/10 text-status-danger hover:bg-red-400/20',
        drive: 'border border-emerald-400/20 bg-emerald-400/10 text-status-success hover:bg-emerald-400/20',
      },
      size: {
        default: 'min-h-9 px-3 py-1.5',
        sm: 'h-8 px-2.5 text-xs',
        lg: 'h-10 px-4 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
