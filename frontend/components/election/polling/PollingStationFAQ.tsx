import React from 'react';
import FAQSection from '@/components/seo/FAQSection';

interface PollingStationFAQProps {
  constituencyName: string;
  year: number;
}

export default function PollingStationFAQ({ constituencyName, year }: PollingStationFAQProps) {
  const faq = [
    {
      question: "What is Form 20 in Indian assembly elections?",
      answer: "Form 20 is the official Final Result Sheet prepared by the Returning Officer under Rule 56C(2) of the Conduct of Elections Rules, 1961. It records the precise vote count received by every contesting candidate, as well as NOTA and rejected ballots, across each individual Electronic Voting Machine (EVM) in every designated polling station within the constituency."
    },
    {
      question: `Why do some polling stations in ${constituencyName} not have candidate results?`,
      answer: `Polling station entries are created from the official Election Commission of India (ECI) master demarcations published before the election. Candidate voting tallies are populated only upon official ingestion and cryptographic validation of the Returning Officer's certified Form 20 document. Stations without votes reflect pre-election demarcations or delayed Form 20 digitization, not zero votes.`
    },
    {
      question: "Can polling stations change between different elections?",
      answer: "Yes. Polling stations in Tamil Nadu frequently undergo changes between election cycles due to ECI rationalisation guidelines, urban expansion, voter density growth, and building renovations. Polling station serial numbers are reassigned sequentially every election, meaning Booth 10 in one election rarely shares the identical geographical catchment area with Booth 10 in a previous election."
    },
    {
      question: "What is polling station rationalisation?",
      answer: "Polling station rationalisation is a statutory delimitation exercise conducted by District Election Officers prior to every general election. Under statutory guidelines, any polling station where the registered electorate exceeds 1,200 voters in urban centres or 1,500 voters in rural areas is bifurcated into auxiliary polling stations located in the same campus to prevent queue congestion on polling day."
    },
    {
      question: "How is voter turnout calculated for a polling station?",
      answer: "Turnout percentage for an individual polling station is calculated by dividing the total votes polled (including valid EVM votes and NOTA) by the verified total registered electorate assigned to that specific station, multiplied by 100. Turnout is calculated only when both valid electorate and vote counts exist."
    },
    {
      question: "What is the difference between a polling station and a polling booth?",
      answer: "Statutorily, a 'Polling Station' is the official territorial unit and institution designated by the Election Commission of India to serve specific demarcated streets and revenue localities. A 'Polling Booth' refers to the physical voting compartment or room inside the polling station campus where EVMs are operated by presiding officers."
    },
    {
      question: `What is the significance of polling station wise results for ${constituencyName}?`,
      answer: `Polling station wise results for ${constituencyName} provide granular, booth-level data on voter behavior. This allows researchers and citizens to identify specific geographic pockets of support and understand how different demographics within the constituency voted in the ${year} election.`
    }
  ];

  return (
    <div className="mt-20 border-t border-[#F4B63D]/10 pt-20">
      <FAQSection 
        faqs={faq} 
        title={`${constituencyName} Booth-Level Results: FAQ & Methodology`}
        className="max-w-7xl mx-auto"
      />
    </div>
  );
}
