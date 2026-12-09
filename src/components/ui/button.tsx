import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-blue-500/60 disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        default: 'bg-blue-600 text-white hover:bg-blue-500 shadow-sm',
        secondary: 'bg-white/[0.06] text-[#EDEDEF] border border-white/[0.08] hover:bg-white/[0.1]',
        ghost: 'text-[#9BA1A6] hover:bg-white/[0.06] hover:text-[#EDEDEF]',
        destructive: 'bg-red-500/15 text-red-400 border border-red-500/25 hover:bg-red-500/25',
        outline: 'border border-white/[0.1] bg-transparent text-[#EDEDEF] hover:bg-white/[0.05]',
        youtube: 'bg-red-600/90 text-white hover:bg-red-500',
        drive: 'bg-emerald-600/90 text-white hover:bg-emerald-500',
      },
      size: {
        default: 'h-8 px-3 py-1.5',
        sm: 'h-7 px-2.5 text-xs',
        lg: 'h-9 px-4 text-sm',
        icon: 'h-8 w-8',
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
