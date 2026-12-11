export interface Profile {
  id: string
  display_name: string
  avatar: string | null
}

export interface Membership {
  workspaceId: string
  workspaceName: string
  me: Profile
  partner: Profile | null
}
