// Cards from the score strip on the ESPN homepage (espn.com), saved Dec 12, 2026
// (#62). Trimmed: logos, header links and empty wrappers removed, ids added.
// ESPN really writes "lastcscore_item--winner" with no space on a home winner.

/** Live: Hornets @ Wizards, 2nd quarter. */
export const LIVE_CARD = `
  <div class="cscore nba top cscore--live js-show" data-id="401910091" tabindex="0" id="live">
    <a class="cscore_link" href="/nba/game?gameId=401910091">
      <div class="cscore_overview">
        <div class="cscore_date-time" data-behavior="date_time" data-date="2026-12-13T00:00:00Z">
          <span class="cscore_time time">10:06 - 2nd</span>
        </div>
      </div>
      <div class="cscore_details">
        <ul class="cscore_competitors">
          <li class="cscore_item cscore_item--away">
            <div class="cscore_team icon-font-after" id="cha-team">
              <div class="cscore_truncate">
                <span class="cscore_name cscore_name--long">Charlotte Hornets</span>
                <span class="cscore_name cscore_name--short">Hornets</span>
                <span class="cscore_name cscore_name--abbrev">CHA</span>
              </div>
              <div class="cscore_score update__score" id="cha-score">19</div>
            </div>
          </li>
          <li class="cscore_item cscore_item--home last">
            <div class="cscore_team icon-font-after" id="wsh-team">
              <div class="cscore_truncate">
                <span class="cscore_name cscore_name--long">Washington Wizards</span>
                <span class="cscore_name cscore_name--short">Wizards</span>
                <span class="cscore_name cscore_name--abbrev">WSH</span>
              </div>
              <div class="cscore_score update__score" id="wsh-score">35</div>
            </div>
          </li>
        </ul>
      </div>
    </a>
  </div>`;

/** Final: Bucks @ Grizzlies, Memphis won (arrow drawn by the winner's ::after). */
export const FINAL_CARD = `
  <div class="cscore nba top cscore--final cscore--home-winner js-show" data-id="401910090" tabindex="0" id="final">
    <div class="cscore_link" href="/nba/game/_/gameId/401910090/bucks-grizzlies">
      <div class="cscore_overview">
        <div class="cscore_date-time" data-behavior="date_time" data-date="2026-12-12T22:00:00Z">
          <span class="cscore_time time">Final</span>
        </div>
      </div>
      <a class="cscore_details" href="/nba/game/_/gameId/401910090/bucks-grizzlies">
        <ul class="cscore_competitors">
          <li class="cscore_item cscore_item--away cscore_item--loser">
            <div class="cscore_team icon-font-after" id="mil-team">
              <div class="cscore_truncate" id="mil-names">
                <span class="cscore_name cscore_name--long">Milwaukee Bucks</span>
                <span class="cscore_name cscore_name--short">Bucks</span>
                <span class="cscore_name cscore_name--abbrev">MIL</span>
              </div>
              <div class="cscore_score update__score" id="mil-score">103</div>
            </div>
          </li>
          <li class="cscore_item cscore_item--home lastcscore_item--winner">
            <div class="cscore_team icon-font-after" id="mem-team">
              <div class="cscore_truncate" id="mem-names">
                <span class="cscore_name cscore_name--long">Memphis Grizzlies</span>
                <span class="cscore_name cscore_name--short">Grizzlies</span>
                <span class="cscore_name cscore_name--abbrev">MEM</span>
              </div>
              <div class="cscore_score update__score" id="mem-score">136</div>
            </div>
          </li>
        </ul>
      </a>
    </div>
  </div>`;

/** College basketball: "MIA" here is Miami, not the Heat. Must be left alone. */
export const COLLEGE_CARD = `
  <div class="cscore mens-college-basketball top cscore--live js-show" data-id="401906872" tabindex="0" id="college">
    <a class="cscore_link" href="/mens-college-basketball/game?gameId=401906872">
      <div class="cscore_date-time" data-behavior="date_time" data-date="2026-12-12T23:30:00Z">
        <span class="cscore_time time">3:56 - 2nd</span>
      </div>
      <ul class="cscore_competitors">
        <li class="cscore_item cscore_item--away">
          <div class="cscore_team icon-font-after" id="college-team">
            <div class="cscore_truncate">
              <span class="cscore_name cscore_name--long">Miami Hurricanes</span>
              <span class="cscore_name cscore_name--short">Miami</span>
              <span class="cscore_name cscore_name--abbrev">MIA</span>
            </div>
            <div class="cscore_score update__score" id="college-score">30</div>
          </div>
        </li>
        <li class="cscore_item cscore_item--home last">
          <div class="cscore_team icon-font-after">
            <div class="cscore_truncate">
              <span class="cscore_name cscore_name--long">Texas Longhorns</span>
              <span class="cscore_name cscore_name--short">Texas</span>
              <span class="cscore_name cscore_name--abbrev">TEX</span>
            </div>
            <div class="cscore_score update__score">28</div>
          </div>
        </li>
      </ul>
    </a>
  </div>`;

export const HOMEPAGE_STRIP = `
  <section class="scores">${COLLEGE_CARD}${LIVE_CARD}${FINAL_CARD}</section>`;
