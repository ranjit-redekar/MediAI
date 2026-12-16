import { createContext, useContext } from 'react';
import { defaultConnections, type Connections } from '../data/connections';

export const ConnectionsContext = createContext<{
  config: Connections;
  ready: boolean;
  error: string;
  save: (value: Connections) => Promise<string | null>;
  retry: () => void;
}>({
  config: defaultConnections,
  ready: true,
  error: '',
  save: async () => 'Connections unavailable.',
  retry: () => {},
});
export const useConnections = () => useContext(ConnectionsContext);
