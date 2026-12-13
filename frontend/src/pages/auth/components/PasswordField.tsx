import { useState } from 'react'
import { TextField, type TextFieldProps } from './TextField'

/** Password input with a show/hide toggle. */
export function PasswordField(props: Omit<TextFieldProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-controls={props.id}
          className="h-9 rounded-md px-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-100"
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      }
    />
  )
}
