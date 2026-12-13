/** Shows the email chosen in step 1, with a way back to change it. */
export function EmailBadge({ email, onEdit }: { email: string; onEdit: () => void }) {
  return (
    <div className="flex h-11 items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 pl-3.5 pr-1">
      <p className="min-w-0 truncate text-sm text-zinc-500">
        Continuing as <span className="font-semibold text-zinc-900">{email}</span>
      </p>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Change email (${email})`}
        className="h-9 shrink-0 rounded-md px-3 text-sm font-semibold text-accent hover:bg-white"
      >
        Change
      </button>
    </div>
  )
}
