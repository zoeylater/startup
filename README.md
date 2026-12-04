# TuneCatcher

This application, **TuneCatcher**, will combine guessing elements from the game "GeoGuessr" with music trivia. Every day, you will be given a short snippet of a song. Then, you have to guess where in the world it's from — this could range from Kenya, to Romania, to the USA, with many possibilities in between. The closer you are to the correct country and city, the more points you get. After you have made your guess, you can see how your results compare to the daily high scores. 

### Elevator pitch

Have you ever had a conversation with your friends and wondered who has a better knowledge of music? TuneCatcher combines your music taste with your geography expertise. You can play it solo or try and beat the top 3 daily highscores. Along the way, you are likely to learn some new geography and discover new music. 

### Design

![Design image](public/opening.png)

![Design image](public/page2.png)

![Design image](public/page3.png)

Above are three photos that show the user interface.

1. Start up page: insert username and password.
2. Press the play button to hear a quick snippet of the song, then choose your guess on the map.
3. After you submit, you will be brought to a page that tells you more information. This includes the origin of the song, how far away you were from that location, as well as the artist, song title, and your score.

---

Featured below is a sequence diagram. This shows how the user would interact with the website and the database that stores the daily high scores. 

```mermaid
sequenceDiagram
    actor You
    participant Website
    participant Database

    You->>Website: Log in with your username and password
    Website-->>You: Confirm login, show today's challenge

    You->>Website: Press the play button
    Website-->>You: Send audio clip of the song

    You->>Website: Submit guess (location on map)
    Website-->>You: Return score, correct location, distance, artist, and song title

    Website->>Database: Save guess and score
    Database-->>Website: Confirm saved
```

### Key features

- Secure login with username and password
- Daily refresh of a new song
    - This song then plays on the website
- Combining geography with music trivia
    - Guess the song's location by dropping a pin on the map. The closer you are the more points you earn.
    - This helps you to discover music from diverse countries and cultures
- Storage of user scores in a database
- Real-time leaderboard that shows the top 3 daily high scores

### Technologies

I am going to use the required technologies in the following ways:

- **HTML** - HTML will be used to create the elements on the screen (buttons, containers, forms). In the case of TuneCatcher that would include the play button, the results page and the container for the map. 

- **CSS** - CSS will be used for my color scheme to make sure that it is cohesive and pleasing too look at. Additionally, this is where I will make sure that the application looks good on different screen sizes.

- **React** - React will be used with my live score display. This will update the user interface instantly without needing to be refreshed. Also, this will be used for changing between the login page, gameplay page, and the result page.  

- **Service** - There will be backend service with endpoints for:
    - User authentication
    - Retrieving the daily song
    - Submitting a guess
    - Calculating the score based on distance from the actual location of the song

- **DB/Login** - User accounts, bcrypt password hashes, hashed login-session tokens, daily leaderboards, and generated daily challenges are stored in MongoDB. Registration validates email addresses and accepts any non-empty password up to bcrypt's 72-byte limit. On first startup, the service imports existing account, score, and generated-challenge JSON data into MongoDB. The initial archive entries for November 1 through November 4, 2026, are kept in `service/archive-data.json`; the prebuilt schedule for November 5 through November 30 is in `service/daily-challenge-schedule.json`. The service prepares today's and the next three days' challenges and retries its rolling window every six hours.

- **WebSocket** - The React app connects to the existing Express service at `/ws`. After a score is saved, the service broadcasts a `leaderboard:update` event with the public leaderboard scores to authenticated clients.

- **3rd party APIs** - For the prebuilt November schedule, song, artist, and location are fixed in `service/daily-challenge-schedule.json`. For later dates, the service selects an unused Deezer chart track, verifies artist and recording details with MusicBrainz, and geocodes the artist's origin with Nominatim before saving one challenge per date in MongoDB. The daily-challenge endpoint refreshes the Deezer preview URL when serving either scheduled or generated tracks; preview URLs are not relied on as persistent data because they expire. If Deezer cannot provide a current URL, the challenge remains available and the response clearly marks its audio as temporarily unavailable. Nominatim also remains available for reverse geocoding player map guesses.
    - Leaflet.js with OpenStreetMap tiles provides the interactive map for location guesses. Nominatim reverse geocoding labels a player's selected map location when possible.

## 🚀 Specification Deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [x] I completed the prerequisites for this deliverable (Git commit requirement)
- [x] Proper use of Markdown
- [x] A concise and compelling elevator pitch
- [x] Description of key features
- [x] Description of how you will use each technology including your 3rd party API and use of WebSocket
- [x] One or more rough sketches of your application. Images must be embedded in this file using Markdown image references.

## 🚀 AWS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] **Rented EC2 server** - I did complete this part of the deliverable.
- [X] **Leased domain name** - I did complete this part of the deliverable.
- [X] **Server accessible** from my domain: https://startup.tunecatcher.org/index.html - I did complete this part of the deliverable.

## 🚀 HTML deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [X] **HTML pages** - I did complete this part of the deliverable.
- [X] **Proper HTML element usage** - I did complete this part of the deliverable.
- [X] **Links** - I did complete this part of the deliverable.
- [X] **Text** - I did complete this part of the deliverable.
- [X] **3rd party API placeholder** - I did complete this part of the deliverable.
- [X] **Images** - I did complete this part of the deliverable.
- [X] **Login placeholder** - I did complete this part of the deliverable.
- [X] **DB data placeholder** - I did complete this part of the deliverable.
- [X] **WebSocket placeholder** - I did complete this part of the deliverable.

## 🚀 CSS deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [X] **Visually appealing colors and layout. No overflowing elements.** - I completed this part of the deliverable by creating a cohesive soft blue travel-inspired theme, rounded panels, responsive spacing, and a polished layout across the home, login, about, guess, and result pages.
- [X] **Use of a CSS framework** - I completed this part of the deliverable.
- [X] **All visual elements styled using CSS** - I completed this part of the deliverable.
- [X] **Responsive to window resizing using flexbox and/or grid display** - I completed this part of the deliverable.
- [X] **Use of a imported font** - I completed this part of the deliverable.
- [X] **Use of different types of selectors including element, class, ID, and pseudo selectors** - I did complete this part of the deliverable.

## 🚀 React part 1: Routing deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I did complete the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [X] **Bundled using Vite** - I did complete this part of the deliverable.
- [X] **Components** - I did complete this part of the deliverable.
- [X] **Router** - I did complete this part of the deliverable.

## 🚀 React part 2: Reactivity deliverable

Daily guesses and scores persist in browser storage, with each username's guess kept separate. The login form starts blank on each app load; the signed-in username and password are not saved as login credentials. Daily guesses and scores reset at the next local calendar day, including while the app stays open overnight. The leaderboard loads from the service and updates over WebSockets after saved score submissions; the activity feed includes simulated updates, map clicks place a guess pin and calculate distance-based scores, and the audio sample is capped at 30 seconds. The Results page links to an Archives calendar with an empty state until historical challenges are available. Sign-in uses the Express service's authenticated sessions. Track metadata and previews are provided by the service; leaderboard scores are saved in MongoDB.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [X] **All functionality implemented or mocked out** - Player progress persists locally, daily guesses reset each day, the service-backed leaderboard updates live over WebSockets, map guesses and distance scoring work, and previews are limited to 30 seconds.
- [X] **Hooks** - React state and effects manage page state, persistence, and the simulated live activity feed.

## 🚀 Service deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [X] **Node.js/Express HTTP service** - I completed this part of the deliverable.
- [X] **Static middleware for frontend** - I completed this part of the deliverable.
- [X] **Calls to third party endpoints** - I completed this part of the deliverable.
- [X] **Backend service endpoints** - I completed this part of the deliverable.
- [X] **Frontend calls service endpoints** - I completed this part of the deliverable.
- [X] **Supports registration, login, logout, and restricted endpoint** - I completed this part of the deliverable.
- [X] **Uses BCrypt to hash passwords** - I completed this part of the deliverable.

## 🚀 DB deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [X] **Stores data in MongoDB** - Daily leaderboard scores and saved generated challenges are stored in MongoDB collections.
- [X] **Stores credentials in MongoDB** - Account records are stored in MongoDB with bcrypt password hashes and hashed login-session tokens.

## 🚀 WebSocket deliverable

For this deliverable I did the following. I checked the box `[x]` and added a description for things I completed.

- [X] I completed the prerequisites for this deliverable (Simon deployed, GitHub link, Git commits)
- [x] **Backend listens for WebSocket connection** - The existing Express service upgrades authenticated `/ws` connections on its HTTP port.
- [X] **Frontend makes WebSocket connection** - Signed-in React clients connect and retry with exponential backoff.
- [X] **Vite WebSocket proxy** - During development, Vite proxies `/ws` to `http://localhost:4000` with WebSocket support enabled; `/api` requests use the same backend.
- [X] **Data sent over WebSocket connection** - The service broadcasts `leaderboard:update` only after a score is saved.
- [X] **WebSocket data displayed** - React updates the leaderboard from each event without a page refresh.
- [X] **Application is fully functional** - I completed this part of the deliverable.

For local development, start the service with `node service/index.js 4000` and the frontend with `npm run dev`; Vite proxies API and WebSocket requests to the service on port 4000. To demonstrate live updates, open the app in two browser profiles (for example, a regular window and a private window), sign in to a different account in each, and keep both open. Submit a guess in one window; after its score is saved, the other window's leaderboard updates without refreshing. The map selection itself is never sent over the WebSocket.
