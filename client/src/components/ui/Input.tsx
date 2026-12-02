import { type ReactNode, useId, forwardRef } from 'react'

interface FieldProps {
  label?: ReactNode
  error?: ReactNode
  hint?: ReactNode
}
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement>, FieldProps {
  leftAddon?: ReactNode
  rightAddon?: ReactNode
}

function FieldNote({ id, error, hint }: FieldProps & { id: string }) {
  return error ? <p id={id} role="alert" className="mt-1.5 text-xs text-danger">{error}</p> :
    hint ? <p id={id} className="mt-1.5 text-xs text-text-muted">{hint}</p> : null
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftAddon, rightAddon, type = 'text', className = '', id, 'aria-describedby': describedBy, 'aria-invalid': invalid, ...props }, ref) => {
    const generated = useId()
    const fieldId = id ?? generated
    const noteId = fieldId + '-note'
    return <div className={className}>
      {label && <label htmlFor={fieldId} className="form-label">{label}</label>}
      <div className="relative">
        {leftAddon && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-text-muted">{leftAddon}</div>}
        <input {...props} ref={ref} id={fieldId} type={type} aria-invalid={error ? true : invalid} aria-describedby={[describedBy, error || hint ? noteId : undefined].filter(Boolean).join(' ') || undefined}
          className={`form-input ${leftAddon ? 'pl-9' : ''} ${rightAddon ? 'pr-9' : ''} ${error ? 'border-danger focus:border-danger focus:ring-danger/20' : ''}`} />
        {rightAddon && <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-text-muted">{rightAddon}</div>}
      </div>
      <FieldNote id={noteId} error={error} hint={hint} />
    </div>
  },
)
Input.displayName = 'Input'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement>, FieldProps {
  children: ReactNode
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, hint, className = '', children, id, 'aria-describedby': describedBy, 'aria-invalid': invalid, ...props }, ref) => {
    const generated = useId()
    const fieldId = id ?? generated
    const noteId = fieldId + '-note'
    return <div className={className}>
      {label && <label htmlFor={fieldId} className="form-label">{label}</label>}
      <select {...props} ref={ref} id={fieldId} aria-invalid={error ? true : invalid} aria-describedby={[describedBy, error || hint ? noteId : undefined].filter(Boolean).join(' ') || undefined}
        className={`form-select ${error ? 'border-danger focus:border-danger focus:ring-danger/20' : ''}`}>{children}</select>
      <FieldNote id={noteId} error={error} hint={hint} />
    </div>
  },
)
Select.displayName = 'Select'
