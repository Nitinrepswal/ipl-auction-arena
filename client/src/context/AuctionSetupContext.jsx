import { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'ipl_arena_setup_v1';

const AuctionSetupContext = createContext(null);

function loadInitialSetup() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { selectedFranchise: null, preferredFormat: 'MEGA' };
    const parsed = JSON.parse(raw);
    return {
      selectedFranchise: parsed.selectedFranchise || null,
      preferredFormat: parsed.preferredFormat === 'MINI' ? 'MINI' : 'MEGA',
    };
  } catch {
    return { selectedFranchise: null, preferredFormat: 'MEGA' };
  }
}

export function AuctionSetupProvider({ children }) {
  const [setup, setSetup] = useState(loadInitialSetup);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(setup));
    } catch {
      // Ignore storage quota errors
    }
  }, [setup]);

  const selectFranchise = (franchise) => {
    setSetup((prev) => ({ ...prev, selectedFranchise: franchise }));
  };

  const setPreferredFormat = (format) => {
    setSetup((prev) => ({ ...prev, preferredFormat: format === 'MINI' ? 'MINI' : 'MEGA' }));
  };

  const clearSelection = () => {
    setSetup({ selectedFranchise: null, preferredFormat: 'MEGA' });
  };

  return (
    <AuctionSetupContext.Provider
      value={{
        selectedFranchise: setup.selectedFranchise,
        preferredFormat: setup.preferredFormat,
        selectFranchise,
        setPreferredFormat,
        clearSelection,
      }}
    >
      {children}
    </AuctionSetupContext.Provider>
  );
}

export function useAuctionSetup() {
  const ctx = useContext(AuctionSetupContext);
  if (!ctx) {
    throw new Error('useAuctionSetup must be used within AuctionSetupProvider');
  }
  return ctx;
}
