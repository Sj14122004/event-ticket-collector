import { useState, type FormEvent } from 'react'
import { AuthError, signUp, type AuthUser } from '../../../services/authService'
import { ActionButton } from '../components/ActionButton'
import { Checkbox } from '../components/Checkbox'
import { EmailBadge } from '../components/EmailBadge'
import { PasswordField } from '../components/PasswordField'
import { StrengthMeter } from '../components/StrengthMeter'
import { TextField } from '../components/TextField'
import { MIN_PASSWORD_LENGTH } from '../validation'

interface CreateAccountStepProps {
  email: string
  onEditEmail: () => void
  onSwitchToLogin: () => void
  onSignedUp: (user: AuthUser) => void
}

type Field = 'name' | 'password' | 'confirm' | 'terms'
type Errors = Partial<Record<Field | 'form', string>>

function validate(name: string, password: string, confirm: string, agreed: boolean): Errors {
  const errors: Errors = {}
  if (name.trim().length < 2) errors.name = 'Enter your full name.'
  if (password.length < MIN_PASSWORD_LENGTH) errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  if (!confirm) errors.confirm = 'Enter your password again.'
  else if (confirm !== password) errors.confirm = 'Passwords don’t match.'
  if (!agreed) errors.terms = 'Accept the Terms & Privacy Policy to create an account.'
  return errors
}

/** Step 2 for a new email: name, password with strength meter, confirmation and terms. */
export function CreateAccountStep({ email, onEditEmail, onSwitchToLogin, onSignedUp }: CreateAccountStepProps) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)

  const clearError = (field: Field) => {
    if (errors[field]) setErrors({ ...errors, [field]: undefined })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const found = validate(name, password, confirm, agreed)
    setErrors(found)
    if (Object.keys(found).length > 0) return

    setSubmitting(true)
    try {
      onSignedUp(await signUp({ name, email, password }))
    } catch (error) {
      if (error instanceof AuthError && error.code === 'EMAIL_TAKEN') {
        setErrors({ form: 'An account with this email already exists.' })
      } else if (error instanceof AuthError && error.code === 'VALIDATION') {
        // The server re-checks every field; show its messages next to the fields they belong to.
        const { name: nameError, password: passwordError, email: emailError } = error.fields
        setErrors({ name: nameError, password: passwordError, form: emailError })
      } else {
        setErrors({ form: error instanceof AuthError ? error.message : 'Something went wrong while creating your account. Try again.' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      <EmailBadge email={email} onEdit={onEditEmail} />

      <form noValidate onSubmit={handleSubmit} className="space-y-3">
        <TextField
          id="full-name"
          label="Full name"
          autoComplete="name"
          value={name}
          error={errors.name}
          onChange={(event) => {
            setName(event.target.value)
            clearError('name')
          }}
        />

        <div>
          <PasswordField
            id="new-password"
            label="Password"
            autoComplete="new-password"
            value={password}
            error={errors.password}
            onChange={(event) => {
              setPassword(event.target.value)
              clearError('password')
            }}
          />
          <StrengthMeter password={password} />
        </div>

        <PasswordField
          id="confirm-password"
          label="Confirm password"
          autoComplete="new-password"
          value={confirm}
          error={errors.confirm}
          onChange={(event) => {
            setConfirm(event.target.value)
            clearError('confirm')
          }}
        />

        <Checkbox
          id="accept-terms"
          checked={agreed}
          error={errors.terms}
          onChange={(checked) => {
            setAgreed(checked)
            clearError('terms')
          }}
        >
          I agree to the{' '}
          <a href="#terms" className="font-semibold text-accent hover:underline">Terms</a> &{' '}
          <a href="#privacy" className="font-semibold text-accent hover:underline">Privacy Policy</a>
        </Checkbox>

        {errors.form && (
          <p className="text-sm text-accent-deep" role="alert">
            {errors.form}{' '}
            <button type="button" onClick={onSwitchToLogin} className="font-semibold underline">Log in instead</button>
          </p>
        )}

        <ActionButton type="submit" loading={submitting}>Create account</ActionButton>
      </form>
    </div>
  )
}
