export interface Tool {
  id: string;
  name: string;
}

export interface Loan {
  id: string;
  toolId: string;
  member: string;
}
