import html2canvas from 'html2canvas';
import { chatService } from '../services/chatService';

export async function captureErrorScreenshot(errorContext) {
    try {
        const canvas = await html2canvas(document.body, {
            backgroundColor: '#06070A',
            scale: 1,
            useCORS: true,
            logging: false,
        });

        const screenshotData = canvas.toDataURL('image/png');

        await chatService.sendErrorScreenshot({
            screenshotData,
            errorContext: errorContext || 'Page error captured',
            pageUrl: window.location.href,
        });

        return true;
    } catch (err) {
        console.error('Failed to capture screenshot:', err);
        return false;
    }
}
