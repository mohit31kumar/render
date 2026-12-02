import { LoaderCircle } from 'lucide-react'
import { type ReactNode, type ButtonHTMLAttributes, forwardRef } from 'react'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  icon?: ReactNode
  iconPosition?: 'left' | 'right'
  fullWidth?: boolean
  loading?: boolean
  type?: HTMLButtonElement['type']
}

const variantStyles = {
  primary: 'btn-primary', secondary: 'btn-secondary', ghost: 'btn-ghost', danger: 'btn-danger',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({
    children,
    variant = 'primary',
    size = 'md',
    icon,
    iconPosition = 'left',
    fullWidth = false,
    type = 'button',
    loading = false,
    disabled,
    className = '',
    ...props
  }, ref) => {
    const sizeClasses = size === 'sm'
      ? 'btn-sm'
      : ''

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={`${variantStyles[variant]} ${sizeClasses} ${fullWidth ? 'w-full' : ''} ${className}`}
        {...props}
      >
        {loading ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : icon && iconPosition === 'left' && <span aria-hidden="true" className="shrink-0 text-current">{icon}</span>}
        {children}
        {!loading && icon && iconPosition === 'right' && <span aria-hidden="true" className="shrink-0 text-current">{icon}</span>}
      </button>
    )
  },
)

Button.displayName = 'Button'
