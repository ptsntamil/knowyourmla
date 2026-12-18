'use client';

import React, { useMemo, useState } from 'react';
import {
  CompactConstituencyPollingData,
  expandPollingData,
} from '@/lib/services/shared/polling-payload';
import CandidateComparisonSelector from '@/components/election/polling/CandidateComparisonSelector';
import PollingStationTable from '@/components/election/polling/PollingStationTable';
import WinnerFilterCards from '@/components/election/polling/WinnerFilterCards';

interface ClientPollingViewProps {
  initialData: CompactConstituencyPollingData;
  slug: string;
  year: number;
  stationLinkPrefix?: string;
}

const ClientPollingView: React.FC<ClientPollingViewProps> = ({ initialData, slug, year, stationLinkPrefix }) => {
  const expandedData = useMemo(() => expandPollingData(initialData), [initialData]);

  // Select all candidates by default for comparison
  const defaultSelected = initialData.candidates.map(c => c.candidateId);

  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>(defaultSelected);
  const [selectedWinnerId, setSelectedWinnerId] = useState<string | null>(null);

  // Extract unique candidates from the deduplicated candidate list
  const candidates = useMemo(
    () =>
      initialData.candidates.map(c => ({
        id: c.candidateId,
        name: c.name,
        partyShort: c.partyShort,
        colorBg: c.partyColorBg,
        colorText: c.partyColorText,
      })),
    [initialData.candidates]
  );

  return (
    <div className="space-y-8">
      <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-8">
        <CandidateComparisonSelector 
          candidates={candidates}
          selectedCandidateIds={selectedCandidateIds}
          onChange={setSelectedCandidateIds}
        />

        <div className="pt-8 border-t border-slate-50">
          <WinnerFilterCards 
            stations={expandedData.pollingStations}
            selectedWinnerId={selectedWinnerId}
            onSelectWinner={setSelectedWinnerId}
          />
        </div>
      </div>

      <PollingStationTable 
        stations={expandedData.pollingStations}
        constituencySlug={slug}
        year={year}
        selectedCandidateIds={selectedCandidateIds}
        selectedWinnerId={selectedWinnerId}
        onResetWinnerFilter={() => setSelectedWinnerId(null)}
        lookups={expandedData.lookups}
        stationLinkPrefix={stationLinkPrefix}
      />
    </div>
  );
};

export default ClientPollingView;
