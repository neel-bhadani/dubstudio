import { createContext, useContext, useState, useCallback } from 'react';

const BackgroundContext = createContext(null);

export const BackgroundProvider = ({ children }) => {
  const [variant, setVariant] = useState('default');

  const changeVariant = useCallback((v) => setVariant(v), []);

  return (
    <BackgroundContext.Provider value={{ variant, changeVariant }}>
      {children}
    </BackgroundContext.Provider>
  );
};

export const useBackgroundVariant = () => {
  const ctx = useContext(BackgroundContext);
  return ctx || { variant: 'default', changeVariant: () => {} };
};
