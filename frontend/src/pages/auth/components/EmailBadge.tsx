/** Shows the email chosen in step 1, with a way back to change it. */
export function EmailBadge({ email, onEdit }: { email: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pl-3.5 pr-1.5">
      <div className="min-w-0">
        <p className="text-xs text-zinc-500">Continuing as</p>
        <p className="truncate font-semibold text-zinc-900">{email}</p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Change email (${email})`}
        className="h-10 shrink-0 rounded-md px-3 text-sm font-semibold text-accent hover:bg-white"
      >
        Change
      </button>
    </div>
  )
}
