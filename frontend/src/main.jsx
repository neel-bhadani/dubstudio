import ReactDOM from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/shared/Toast';
import { ThemeProvider } from './components/shared/ThemeContext';
import { BackgroundProvider } from './components/ui/BackgroundContext';
import './index.css';
import './design/nexon.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <ThemeProvider>
    <ToastProvider>
      <BackgroundProvider>
        <App />
      </BackgroundProvider>
    </ToastProvider>
  </ThemeProvider>
);