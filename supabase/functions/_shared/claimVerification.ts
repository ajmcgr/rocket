type AppOwner = { user_id: string; revoked_at: string | null; verification_level: string } | null;

export function isDomainVerifiedOwner(owner: AppOwner, userId: string): boolean {
  return owner?.user_id === userId &&
    !owner.revoked_at &&
    owner.verification_level === "domain_verified";
}
