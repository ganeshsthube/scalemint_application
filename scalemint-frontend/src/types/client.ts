export interface ClientAccount {
  id: string;
  name: string | null;
  email: string;
  workspaceId: string;
  workspaceName: string | null;
  createdAt: string;
}

export interface CreateClientAccountInput {
  name: string;
  email: string;
  password: string;
}
