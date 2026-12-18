import { DynamoDBWrapper } from "../dynamodb";
import { ElectionRepository } from "./election.repository";

export class MLARepository {
  private client: DynamoDBWrapper;
  private electionRepo: ElectionRepository;

  constructor(tableName: string = process.env.CANDIDATES_TABLE || "knowyourmla_candidates") {
    this.client = new DynamoDBWrapper(tableName);
    this.electionRepo = new ElectionRepository();
  }

  /**
   * Fetches all winners for a specific year using YearIndex.
   * PK: year = year, Filter: is_winner = true
   */
  async getWinnersByYear(year: number) {
    return this.client.query({
      IndexName: "YearIndex",
      KeyConditionExpression: "#year = :year",
      FilterExpression: "is_winner = :winner",
      ExpressionAttributeNames: {
        "#year": "year",
      },
      ExpressionAttributeValues: {
        ":winner": true,
        ":year": year,
      },
      ProjectionExpression: "PK, person_id, candidate_name, constituency_id, party_id, #year, winning_margin, total_votes, total_assets, education, total_wins, margin_percentage, profile_pic, is_resigned, is_deceased",
    });
  }

  /**
   * Fetches all winners for a specific year including vehicle_assets.
   */
  async getWinnersWithVehiclesByYear(year: number) {
    return this.client.query({
      IndexName: "YearIndex",
      KeyConditionExpression: "#year = :year",
      FilterExpression: "is_winner = :winner",
      ExpressionAttributeNames: {
        "#year": "year",
      },
      ExpressionAttributeValues: {
        ":winner": true,
        ":year": year,
      },
      ProjectionExpression: "PK, person_id, candidate_name, constituency_id, party_id, #year, vehicle_assets, asset_breakup, profile_pic, is_resigned, is_deceased",
    });
  }

  /**
   * Resolves the candidate `year` values to query for a range.
   *
   * Bye-elections are registered in the elections table with the calendar `year`
   * (e.g. 2026, category "Bye-Election") and a `year_code` (e.g. 202610), while
   * candidate records use the code. So we collect `year_code` as well as `year`.
   */
  private async getAssemblyYearCodes(startYear: number, endYear: number): Promise<number[]> {
    const allElections = await this.electionRepo.getAllElections();
    const codes = new Set<number>();
    for (const e of allElections) {
      if (e.type !== "Assembly") continue;
      if (e.year) codes.add(Number(e.year));
      if (e.year_code) codes.add(Number(e.year_code));
    }

    const targetYears = Array.from(codes)
      .filter((y) => Number.isFinite(y) && y >= startYear && y <= endYear)
      .sort((a, b) => a - b);

    // Fallback if the elections table is empty or missing data
    return targetYears.length > 0 ? targetYears : [startYear];
  }

  /**
   * Fetches winners within a year range. 
   * Note: Queries only valid election years dynamically fetched from the elections table.
   */
  async getWinnersByYearRange(startYear: number, endYear: number) {
    const targetYears = await this.getAssemblyYearCodes(startYear, endYear);

    const results = await Promise.all(targetYears.map(y => this.getWinnersByYear(y)));
    return results.flat();
  }

  /**
   * Fetches winners within a year range including vehicle_assets.
   */
  async getWinnersWithVehiclesByYearRange(startYear: number, endYear: number) {
    const targetYears = await this.getAssemblyYearCodes(startYear, endYear);

    const results = await Promise.all(targetYears.map(y => this.getWinnersWithVehiclesByYear(y)));
    return results.flat();
  }

  /**
   * Fetches all candidates for a specific year using YearIndex.
   */
  async getAllCandidatesByYear(year: number) {
    return this.client.query({
      IndexName: "YearIndex",
      KeyConditionExpression: "#year = :year",
      ExpressionAttributeNames: {
        "#year": "year",
      },
      ExpressionAttributeValues: {
        ":year": year,
      },
      ProjectionExpression: "PK, person_id, candidate_name, constituency_id, party_id, #year, is_winner, is_resigned, is_deceased, total_votes, vote_percent, turnout_percent, total_assets, total_liabilities, age, sex, winning_margin, district_id, constituency_name, district_name, profile_pic, education, criminal_cases, profession, is_incumbent, new_comer, is_star_canidate, is_star_candidate, author_foused, author_focused, deposit_lost",
    });
  }

  /**
   * Fetches candidates for a specific constituency and year.
   */
  async getCandidatesByConstituencyAndYear(constituencyId: string, year: number) {
    return this.client.query({
      IndexName: "ConstituencyIndex",
      KeyConditionExpression: "constituency_id = :cid",
      FilterExpression: "#year = :year",
      ExpressionAttributeNames: {
        "#year": "year",
      },
      ExpressionAttributeValues: {
        ":cid": constituencyId,
        ":year": year,
      },
      // Projection: Slightly more detail for constituency-level candidate list
      ProjectionExpression: "PK, person_id, candidate_name, constituency_id, party_id, #year, is_winner, is_resigned, is_deceased, total_assets, criminal_cases, education, profile_pic, winning_margin, total_votes, is_incumbent, new_comer",
    });
  }
}
