import {
  IndexIcon,
  InvestmentPlanIcon,
  OfferIcon,
  SimulationIcon,
  type IconComponent,
} from '../ui/icons';

export interface InvestmentSimulatorSection {
  readonly path: string;
  // Other screens found through this one, which the header shows as part of it.
  readonly relatedPaths?: readonly string[];
  readonly label: string;
  readonly Icon: IconComponent;
}

// The context's screens as the app's header links to them.
export const investmentSimulatorSections: readonly InvestmentSimulatorSection[] =
  [
    {
      path: '/simulacoes',
      label: 'Simulações',
      Icon: SimulationIcon,
    },
    {
      path: '/planos',
      label: 'Planos',
      Icon: InvestmentPlanIcon,
    },
    {
      path: '/ofertas',
      label: 'Ofertas',
      Icon: OfferIcon,
    },
    {
      path: '/indices',
      relatedPaths: ['/previsoes'],
      label: 'Índices',
      Icon: IndexIcon,
    },
  ];
