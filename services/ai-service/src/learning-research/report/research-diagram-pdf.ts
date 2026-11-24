import type { Content } from 'pdfmake/interfaces';
import type { AppTechBlueprintV1, BlueprintStackLayerV1 } from '@lms/types';

const LAYER_LABELS: Record<'vi' | 'en', Record<BlueprintStackLayerV1, string>> = {
  vi: {
    FRONTEND: 'Giao diện (Frontend)',
    BACKEND: 'Xử lý nghiệp vụ (Backend)',
    DATABASE: 'Cơ sở dữ liệu',
    AUTH_SECURITY: 'Xác thực & Bảo mật',
    API_REALTIME: 'API & Thời gian thực',
    AI_INTEGRATION: 'Tích hợp AI',
    DEVOPS_HOSTING: 'Triển khai & Hạ tầng',
    TESTING_MONITORING: 'Kiểm thử & Giám sát',
  },
  en: {
    FRONTEND: 'Frontend',
    BACKEND: 'Backend',
    DATABASE: 'Database',
    AUTH_SECURITY: 'Auth & Security',
    API_REALTIME: 'API & Realtime',
    AI_INTEGRATION: 'AI Integration',
    DEVOPS_HOSTING: 'DevOps & Hosting',
    TESTING_MONITORING: 'Testing & Monitoring',
  },
};

function buildArrowConnector(): Content {
  return {
    margin: [0, 2, 0, 2],
    alignment: 'center',
    canvas: [
      {
        type: 'line',
        x1: 257,
        y1: 0,
        x2: 257,
        y2: 14,
        lineWidth: 1.4,
        lineColor: '#1d4ed8',
      },
      {
        type: 'polyline',
        closePath: true,
        color: '#1d4ed8',
        points: [
          { x: 253, y: 11 },
          { x: 261, y: 11 },
          { x: 257, y: 17 },
        ],
      },
    ],
  };
}

/**
 * Renders a deterministic architecture diagram using native pdfmake canvas + text nodes.
 * Avoids svg-to-pdfkit to guarantee full Vietnamese Unicode glyph rendering via NotoSans.
 */
export function buildArchitectureDiagramContent(
  blueprint: AppTechBlueprintV1,
  language: 'vi' | 'en',
): Content | null {
  const flowSteps = blueprint.architectureOverview.componentFlow.slice(0, 6);
  const stackItems = blueprint.stackRecommendations.slice(0, 6);

  if (flowSteps.length === 0 && stackItems.length === 0) {
    return null;
  }

  const stackBlocks: Content[] = [];

  if (flowSteps.length > 0) {
    stackBlocks.push({
      text: language === 'vi' ? 'Sơ đồ luồng thành phần hệ thống' : 'System Component Flow Diagram',
      style: 'diagramCaption',
      margin: [0, 4, 0, 6],
    });

    flowSteps.forEach((step, idx) => {
      stackBlocks.push({
        table: {
          widths: [24, '*'],
          body: [
            [
              {
                text: `${idx + 1}`,
                bold: true,
                fontSize: 9,
                color: '#ffffff',
                fillColor: '#1d4ed8',
                alignment: 'center',
                margin: [2, 6, 2, 6],
              },
              {
                text: step,
                fontSize: 9.5,
                color: '#1e293b',
                fillColor: '#eff6ff',
                margin: [8, 6, 8, 6],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 1,
          vLineWidth: () => 1,
          hLineColor: () => '#1d4ed8',
          vLineColor: () => '#1d4ed8',
        },
      });

      if (idx < flowSteps.length - 1) {
        stackBlocks.push(buildArrowConnector());
      }
    });
  }

  if (stackItems.length > 0) {
    stackBlocks.push({
      text: language === 'vi' ? 'Các tầng công nghệ chính' : 'Core Technology Layers',
      style: 'diagramCaption',
      margin: [0, 10, 0, 6],
    });

    const rows: Array<Array<{ stack: Content[]; fillColor: string; margin: [number, number, number, number] }>> = [];
    for (let i = 0; i < stackItems.length; i += 2) {
      const pair = [stackItems[i], stackItems[i + 1]];
      rows.push(
        pair.map((item) => {
          if (!item) {
            return { stack: [{ text: '' }], fillColor: '#ffffff', margin: [0, 0, 0, 0] };
          }
          const layerLabel = LAYER_LABELS[language][item.layer] ?? item.layer;
          const versionSuffix = item.recommendedVersionOrTier ? ` (${item.recommendedVersionOrTier})` : '';
          return {
            fillColor: '#eff6ff',
            margin: [8, 6, 8, 6],
            stack: [
              { text: layerLabel, fontSize: 8, bold: true, color: '#1d4ed8' },
              {
                text: `${item.recommendedChoice}${versionSuffix}`,
                fontSize: 9.5,
                bold: true,
                color: '#1e293b',
                margin: [0, 2, 0, 0],
              },
            ],
          };
        }),
      );
    }

    stackBlocks.push({
      table: {
        widths: ['*', '*'],
        dontBreakRows: true,
        body: rows,
      },
      layout: {
        hLineWidth: () => 0.8,
        vLineWidth: () => 0.8,
        hLineColor: () => '#93c5fd',
        vLineColor: () => '#93c5fd',
      },
    });
  }

  return {
    unbreakable: false,
    margin: [0, 6, 0, 10],
    stack: stackBlocks,
  };
}
