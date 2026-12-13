/**
 * Database migrations, applied in order and recorded in schema_migrations.
 * Never edit a migration that has shipped: add a new one instead.
 */
export interface Migration {
  name: string
  sql: string
}

export const migrations: Migration[] = [
  {
    name: '001_create_users',
    sql: `
      CREATE TABLE users (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
        email         text NOT NULL CHECK (email = lower(email)),
        password_hash text,
        role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now()
      );
      -- Emails are stored lower-case, so a plain unique index makes them case-insensitively unique.
      CREATE UNIQUE INDEX users_email_key ON users (email);
    `,
  },
  {
    name: '002_create_login_failures',
    sql: `
      CREATE TABLE login_failures (
        email          text PRIMARY KEY,
        failure_count  integer NOT NULL CHECK (failure_count > 0),
        last_failed_at timestamptz NOT NULL
      );
    `,
  },
  {
    name: '003_create_one_time_tokens',
    sql: `
      CREATE TABLE one_time_tokens (
        token_hash text PRIMARY KEY,
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        purpose    text NOT NULL CHECK (purpose IN ('magic_link', 'password_reset')),
        expires_at timestamptz NOT NULL,
        used_at    timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX one_time_tokens_user_id_idx ON one_time_tokens (user_id);
      CREATE INDEX one_time_tokens_expires_at_idx ON one_time_tokens (expires_at);
    `,
  },
  {
    name: '004_add_users_google_id',
    sql: `
      -- Google's stable account id ("sub"), set once someone signs in with Google.
      ALTER TABLE users ADD COLUMN google_id text;
      CREATE UNIQUE INDEX users_google_id_key ON users (google_id);
    `,
  },
  {
    name: '005_create_passkeys',
    sql: `
      -- WebAuthn credentials. A user can save several (laptop, phone, security key).
      CREATE TABLE passkeys (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        credential_id text NOT NULL,
        public_key    bytea NOT NULL,
        counter       bigint NOT NULL DEFAULT 0 CHECK (counter >= 0),
        transports    text[] NOT NULL DEFAULT '{}',
        device_type   text NOT NULL CHECK (device_type IN ('singleDevice', 'multiDevice')),
        backed_up     boolean NOT NULL,
        name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
        created_at    timestamptz NOT NULL DEFAULT now(),
        last_used_at  timestamptz
      );
      CREATE UNIQUE INDEX passkeys_credential_id_key ON passkeys (credential_id);
      CREATE INDEX passkeys_user_id_idx ON passkeys (user_id);

      -- Challenges handed to the browser, each usable once and only for a few minutes.
      CREATE TABLE webauthn_challenges (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        challenge  text NOT NULL,
        ceremony   text NOT NULL CHECK (ceremony IN ('registration', 'authentication')),
        user_id    uuid REFERENCES users (id) ON DELETE CASCADE,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX webauthn_challenges_expires_at_idx ON webauthn_challenges (expires_at);
    `,
  },
  {
    name: '006_create_venues_and_events',
    sql: `
      -- Places events happen. The coordinates find venues near someone.
      CREATE TABLE venues (
        id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name      text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 1 AND 120),
        area      text NOT NULL,
        city      text NOT NULL,
        latitude  double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
        longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180)
      );
      CREATE INDEX venues_city_idx ON venues (city);

      -- Anyone signed in can add an event; created_by is null for events that came with the app.
      CREATE TABLE events (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code            text NOT NULL CHECK (code = upper(code) AND char_length(code) BETWEEN 2 AND 40),
        name            text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
        description     text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
        category        text NOT NULL CHECK (category IN ('concert', 'festival', 'conference', 'sports', 'theatre', 'comedy', 'exhibition', 'esports')),
        venue_id        uuid NOT NULL REFERENCES venues (id),
        starts_at       timestamptz NOT NULL,
        price           numeric(10, 2) NOT NULL CHECK (price >= 0),
        seats_total     integer NOT NULL CHECK (seats_total > 0),
        seats_available integer NOT NULL CHECK (seats_available BETWEEN 0 AND seats_total),
        image_url       text,
        created_by      uuid REFERENCES users (id) ON DELETE SET NULL,
        created_at      timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX events_code_key ON events (code);
      CREATE INDEX events_starts_at_idx ON events (starts_at);
      CREATE INDEX events_venue_id_idx ON events (venue_id);

      -- Events a user bookmarked ("Saved").
      CREATE TABLE saved_events (
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        event_id   uuid NOT NULL REFERENCES events (id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, event_id)
      );

      INSERT INTO venues (name, area, city, latitude, longitude) VALUES
        ('Harbour Dome', 'Worli', 'Mumbai', 19.0176, 72.817),
        ('The Cellar Club', 'Colaba', 'Mumbai', 18.9067, 72.8147),
        ('Royal Crescent Theatre', 'Bandra West', 'Mumbai', 19.0596, 72.8295),
        ('Northgate Arena', 'Andheri East', 'Mumbai', 19.1136, 72.8697),
        ('Lumen Gallery', 'Hauz Khas', 'Delhi', 28.5494, 77.2001),
        ('Capital Grounds', 'Pragati Maidan', 'Delhi', 28.6181, 77.2436),
        ('Riverside Fields', 'Mayur Vihar', 'Delhi', 28.604, 77.295),
        ('Garden City Arena', 'Koramangala', 'Bengaluru', 12.9352, 77.6245),
        ('The Loft', 'Indiranagar', 'Bengaluru', 12.9784, 77.6408),
        ('Whitefield Convention Hall', 'Whitefield', 'Bengaluru', 12.9698, 77.75),
        ('Deccan Amphitheatre', 'Deccan Gymkhana', 'Pune', 18.5167, 73.8411),
        ('Koregaon Comedy House', 'Koregaon Park', 'Pune', 18.5362, 73.894);
    `,
  },
  {
    name: '007_seed_sample_events',
    sql: `
      -- Sample events so a new install has something to browse. Dates are relative to when this runs.
      INSERT INTO events (code, name, description, category, venue_id, starts_at, price, seats_total, seats_available) VALUES
        ('NEON-TIDES', 'Neon Tides Live', 'An electronic night on the waterfront, with a light show over the sea.', 'concert', (SELECT id FROM venues WHERE name = 'Harbour Dome'), date_trunc('hour', now()) + interval '2 days' + interval '19 hours', 1499, 500, 500),
        ('BRASS-JAZZ', 'Midnight Brass Jazz Night', 'A big band plays late into the night.', 'concert', (SELECT id FROM venues WHERE name = 'The Cellar Club'), date_trunc('hour', now()) + interval '5 days' + interval '19 hours', 899, 120, 120),
        ('WILDFLOWER', 'Wildflower Folk Festival', 'Two stages of folk and indie music, food stalls and a craft market.', 'festival', (SELECT id FROM venues WHERE name = 'Riverside Fields'), date_trunc('hour', now()) + interval '9 days' + interval '19 hours', 1999, 2000, 2000),
        ('DERBY-FINAL', 'City Derby Final', 'The season decider under the floodlights.', 'sports', (SELECT id FROM venues WHERE name = 'Northgate Arena'), date_trunc('hour', now()) + interval '12 days' + interval '19 hours', 550, 8000, 8000),
        ('LAUGH-LAMENT', 'Laughter and Lament', 'Stand-up comedy with five rising comics.', 'comedy', (SELECT id FROM venues WHERE name = 'Koregaon Comedy House'), date_trunc('hour', now()) + interval '3 days' + interval '19 hours', 399, 150, 150),
        ('CELLAR-LAUGHS', 'Cellar Laughs: Open Mic', 'New comics try out their sets. Expect surprises.', 'comedy', (SELECT id FROM venues WHERE name = 'The Cellar Club'), date_trunc('hour', now()) + interval '4 days' + interval '19 hours', 249, 80, 80),
        ('GREEN-PLANET', 'Green Planet Climate Expo', 'Exhibits and talks on climate solutions, for all ages.', 'exhibition', (SELECT id FROM venues WHERE name = 'Lumen Gallery'), date_trunc('hour', now()) + interval '5 days' + interval '19 hours', 299, 600, 600),
        ('SILVER-SWAN', 'The Silver Swan Ballet', 'A classic ballet in three acts.', 'theatre', (SELECT id FROM venues WHERE name = 'Royal Crescent Theatre'), date_trunc('hour', now()) + interval '6 days' + interval '19 hours', 1299, 400, 400),
        ('GLASS-ORCHARD', 'The Glass Orchard', 'A new play about family, memory and a fragile inheritance.', 'theatre', (SELECT id FROM venues WHERE name = 'Deccan Amphitheatre'), date_trunc('hour', now()) + interval '8 days' + interval '19 hours', 699, 300, 300),
        ('ESPORTS-FINALS', 'Global Esports Finals', 'The top eight teams battle for the cup on the big screen.', 'esports', (SELECT id FROM venues WHERE name = 'Garden City Arena'), date_trunc('hour', now()) + interval '7 days' + interval '19 hours', 999, 3000, 3000),
        ('DEVSUMMIT-27', 'DevSummit 2027', 'Two days of talks and workshops for software developers.', 'conference', (SELECT id FROM venues WHERE name = 'Whitefield Convention Hall'), date_trunc('hour', now()) + interval '20 days' + interval '19 hours', 4999, 1200, 1200),
        ('HEALTH-FORUM', 'FutureHealth Forum', 'Doctors, founders and researchers on the future of care.', 'conference', (SELECT id FROM venues WHERE name = 'Capital Grounds'), date_trunc('hour', now()) + interval '15 days' + interval '19 hours', 2499, 900, 900),
        ('INDIE-LOFT', 'Indie Night at The Loft', 'Three local bands, one small room.', 'concert', (SELECT id FROM venues WHERE name = 'The Loft'), date_trunc('hour', now()) + interval '2 days' + interval '19 hours', 599, 200, 200),
        ('MONSOON-FEST', 'Monsoon Music Festival', 'A weekend of rock, pop and rain.', 'festival', (SELECT id FROM venues WHERE name = 'Garden City Arena'), date_trunc('hour', now()) + interval '25 days' + interval '19 hours', 2999, 5000, 5000);
    `,
  },
  {
    name: '008_create_bookings',
    sql: `
      -- Prices are copied at booking time, so later price changes don't rewrite history.
      CREATE TABLE bookings (
        id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        event_id     uuid NOT NULL REFERENCES events (id) ON DELETE CASCADE,
        tickets      integer NOT NULL CHECK (tickets BETWEEN 1 AND 10),
        unit_price   numeric(10, 2) NOT NULL CHECK (unit_price >= 0),
        discount     numeric(10, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
        total_price  numeric(10, 2) NOT NULL CHECK (total_price >= 0),
        promo_code   text,
        status       text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
        pass_code    text NOT NULL UNIQUE,
        created_at   timestamptz NOT NULL DEFAULT now(),
        cancelled_at timestamptz
      );
      CREATE INDEX bookings_user_id_idx ON bookings (user_id);
      CREATE INDEX bookings_event_id_idx ON bookings (event_id);
    `,
  },
  {
    name: '009_create_bill_splits',
    sql: `
      -- "I want to split N tickets for this event": the host plus whoever joins share the bill.
      CREATE TABLE bill_splits (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        event_id   uuid NOT NULL REFERENCES events (id) ON DELETE CASCADE,
        host_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        seats      integer NOT NULL CHECK (seats BETWEEN 2 AND 10),
        note       text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
        created_at timestamptz NOT NULL DEFAULT now(),
        closed_at  timestamptz
      );
      -- One open split per host per event.
      CREATE UNIQUE INDEX bill_splits_one_open_per_host ON bill_splits (event_id, host_id) WHERE closed_at IS NULL;

      CREATE TABLE bill_split_members (
        split_id  uuid NOT NULL REFERENCES bill_splits (id) ON DELETE CASCADE,
        user_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        PRIMARY KEY (split_id, user_id)
      );
      CREATE INDEX bill_split_members_user_id_idx ON bill_split_members (user_id);
    `,
  },
  {
    name: '010_add_user_settings',
    sql: `
      -- Where the user is (to show events near them) and how the app looks for them.
      ALTER TABLE users
        ADD COLUMN city  text,
        ADD COLUMN theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('dark', 'light', 'system'));
    `,
  },
  {
    name: '011_create_notifications',
    sql: `
      -- What the bell in the navbar shows. dedupe_key stops repeats, such as a second reminder for one booking.
      CREATE TABLE notifications (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        kind       text NOT NULL CHECK (kind IN ('booking_confirmed', 'booking_cancelled', 'event_reminder', 'split_joined', 'split_full', 'security')),
        title      text NOT NULL CHECK (char_length(title) <= 200),
        body       text NOT NULL DEFAULT '' CHECK (char_length(body) <= 500),
        link       text,
        dedupe_key text,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        read_at    timestamptz
      );
      CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC);
      CREATE UNIQUE INDEX notifications_dedupe_key ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
    `,
  },
  {
    name: '012_create_perk_entries',
    sql: `
      -- Free entries into weekly contests; the week is named by the date its contest closes.
      CREATE TABLE perk_entries (
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        contest    text NOT NULL CHECK (contest IN ('draw', 'raffle')),
        week_of    date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, contest, week_of)
      );
    `,
  },
  {
    name: '013_default_theme_dark',
    sql: `
      -- Encore is black and red by default; "system" and "light" stay a choice in Settings.
      ALTER TABLE users ALTER COLUMN theme SET DEFAULT 'dark';
    `,
  },
  {
    name: '014_booking_payments',
    sql: `
      -- Paid bookings start "pending": the seats are held until Stripe confirms payment or the hold runs out.
      ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
      ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired'));
      ALTER TABLE bookings ADD COLUMN payment_session_id text UNIQUE;
      ALTER TABLE bookings ADD COLUMN expires_at timestamptz;
      CREATE INDEX bookings_pending_idx ON bookings (event_id, expires_at) WHERE status = 'pending';
    `,
  },
  {
    name: '015_seed_more_events',
    sql: `
      -- More sample events, so every city has something in each week of the next two months. 7:30 pm India time.
      INSERT INTO events (code, name, description, category, venue_id, starts_at, price, seats_total, seats_available)
      SELECT s.code, s.name, s.description, s.category, v.id,
             (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + make_interval(days => s.days) + interval '19 hours 30 minutes') AT TIME ZONE 'Asia/Kolkata',
             s.price, s.seats, s.seats
      FROM (VALUES
        ('SUNSET-SAX', 'Sunset Sax Sessions', 'Smooth jazz and soul as the sun goes down over the bay.', 'concert', 'The Cellar Club', 10, 799, 120),
        ('TIDEWATER', 'The Tidewater Letters', 'A two-hander about a lighthouse keeper and the letters that kept her going.', 'theatre', 'Royal Crescent Theatre', 14, 899, 400),
        ('PIXEL-ARCADE', 'Pixel Arcade Showdown', 'Fighting-game and racing tournaments, with open play between rounds.', 'esports', 'Northgate Arena', 18, 699, 2500),
        ('COASTLINE-FEST', 'Coastline Food and Music Festival', 'Street food from the coast, three stages and a late-night DJ set.', 'festival', 'Harbour Dome', 30, 1499, 3000),
        ('INK-AND-LIGHT', 'Ink and Light: Modern Calligraphy', 'Large-scale calligraphy and light installations, with live demos at weekends.', 'exhibition', 'Lumen Gallery', 6, 199, 300),
        ('CAPITAL-COMEDY', 'Capital Comedy Night', 'Six comics, one long night of stand-up.', 'comedy', 'Capital Grounds', 11, 599, 800),
        ('WINTER-SKY', 'Winter Sky Indie Festival', 'Indie bands under the open winter sky, with food trucks and a bonfire.', 'festival', 'Riverside Fields', 22, 1799, 4000),
        ('AI-BUILDERS', 'AI Builders Meetup', 'Talks and demos from people shipping AI products, then open networking.', 'conference', 'Capital Grounds', 27, 1499, 700),
        ('RIVERSIDE-T20', 'Riverside T20 Cup Final', 'The two best club sides of the season meet under lights.', 'sports', 'Riverside Fields', 35, 450, 6000),
        ('LOFT-STANDUP', 'Loft Stand-up Thursdays', 'A tight hour of new material in the city''s smallest room.', 'comedy', 'The Loft', 4, 349, 150),
        ('FOUNDERS-EXPO', 'Founders Expo', 'Two hundred young companies show what they are building.', 'exhibition', 'Whitefield Convention Hall', 12, 499, 1500),
        ('CITY-HOOPS', 'City Hoops Showcase', 'An all-star basketball night with a three-point contest at half-time.', 'sports', 'Garden City Arena', 16, 650, 5000),
        ('CANDLELIGHT-STRINGS', 'Chamber Strings by Candlelight', 'A string quartet plays film scores and classics by candlelight.', 'concert', 'The Loft', 24, 999, 120),
        ('RAGAS-STARS', 'Ragas Under the Stars', 'An open-air evening of classical Indian music.', 'concert', 'Deccan Amphitheatre', 5, 699, 800),
        ('IMPROV-JAM', 'Improv Jam Night', 'Made up on the spot from the audience''s suggestions.', 'comedy', 'Koregaon Comedy House', 9, 299, 150),
        ('PAPER-KITES', 'Paper Kites', 'A family drama about three sisters and one summer.', 'theatre', 'Deccan Amphitheatre', 19, 599, 600),
        ('CAMPUS-CLASH', 'Campus Esports Clash', 'College teams compete for the city title.', 'esports', 'Deccan Amphitheatre', 28, 399, 1000),
        ('DECCAN-BOOK-FAIR', 'Deccan Book and Art Fair', 'Publishers, illustrators and readings all day.', 'exhibition', 'Deccan Amphitheatre', 40, 99, 2000),
        ('GHATS-FEST', 'Western Ghats Music Festival', 'Two days of rock, folk and electronic music.', 'festival', 'Deccan Amphitheatre', 55, 2499, 3000),
        ('STAND-UP-SHOWCASE', 'Koregaon Stand-up Showcase', 'Headliners from across the country in one line-up.', 'comedy', 'Koregaon Comedy House', 33, 699, 150)
      ) AS s(code, name, description, category, venue, days, price, seats)
      JOIN venues v ON v.name = s.venue
      ON CONFLICT DO NOTHING;
    `,
  },
  {
    name: '016_clubs',
    sql: `
      -- Club nights are events in their own category.
      ALTER TABLE events DROP CONSTRAINT events_category_check;
      ALTER TABLE events ADD CONSTRAINT events_category_check
        CHECK (category IN ('concert', 'festival', 'conference', 'sports', 'theatre', 'comedy', 'exhibition', 'esports', 'nightlife'));

      -- A dance club is a venue with a music style, opening hours and a picture.
      CREATE TABLE clubs (
        venue_id  uuid PRIMARY KEY REFERENCES venues (id) ON DELETE CASCADE,
        music     text NOT NULL,
        hours     text NOT NULL,
        image_url text NOT NULL
      );

      INSERT INTO venues (name, area, city, latitude, longitude) VALUES
        ('Pulse Nightclub', 'Lower Parel', 'Mumbai', 18.9986, 72.8302),
        ('Neon Jungle', 'Bandra West', 'Mumbai', 19.0640, 72.8340),
        ('Bassline Club', 'Hauz Khas Village', 'Delhi', 28.5535, 77.1940),
        ('Afterglow', 'Connaught Place', 'Delhi', 28.6315, 77.2167),
        ('Echo Chamber', 'Indiranagar', 'Bengaluru', 12.9710, 77.6410),
        ('Midnight Mill', 'MG Road', 'Bengaluru', 12.9756, 77.6067),
        ('Strobe House', 'Koregaon Park', 'Pune', 18.5380, 73.8930),
        ('Groove Garage', 'Baner', 'Pune', 18.5590, 73.7860)
      ON CONFLICT DO NOTHING;

      INSERT INTO clubs (venue_id, music, hours, image_url)
      SELECT v.id, s.music, s.hours, '/images/clubs/' || s.image || '.webp'
      FROM (VALUES
        ('Pulse Nightclub', 'Techno and house', 'Thu to Sun, 10 pm to 3 am', 'pulse'),
        ('Neon Jungle', 'Bollywood and hip-hop', 'Wed to Sun, 9 pm to 2 am', 'neon-jungle'),
        ('Bassline Club', 'Drum and bass, dubstep', 'Fri and Sat, 10 pm to 4 am', 'bassline'),
        ('Afterglow', 'Commercial and retro', 'Thu to Sun, 9 pm to 1 am', 'afterglow'),
        ('Echo Chamber', 'Deep house and disco', 'Wed to Sat, 9 pm to 1 am', 'echo-chamber'),
        ('Midnight Mill', 'EDM and trance', 'Fri to Sun, 10 pm to 2 am', 'midnight-mill'),
        ('Strobe House', 'Techno and progressive', 'Thu to Sat, 10 pm to 3 am', 'strobe-house'),
        ('Groove Garage', 'Punjabi, Bollywood and hip-hop', 'Fri to Sun, 9 pm to 1 am', 'groove-garage')
      ) AS s(venue, music, hours, image)
      JOIN venues v ON v.name = s.venue
      ON CONFLICT DO NOTHING;

      INSERT INTO events (code, name, description, category, venue_id, starts_at, price, seats_total, seats_available, image_url)
      SELECT s.code, s.name, s.description, 'nightlife', v.id,
             (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + make_interval(days => s.days) + interval '22 hours') AT TIME ZONE 'Asia/Kolkata',
             s.price, s.seats, s.seats, c.image_url
      FROM (VALUES
        ('PULSE-TECHNO', 'Pulse Techno Friday', 'Four hours of warehouse techno on the big rig.', 'Pulse Nightclub', 3, 1200, 400),
        ('PULSE-HOUSE', 'Saturday House Party', 'Soulful and tech house until close.', 'Pulse Nightclub', 11, 1500, 400),
        ('JUNGLE-BOLLY', 'Bollywood Bounce', 'Old and new Bollywood hits, all night long.', 'Neon Jungle', 5, 999, 350),
        ('JUNGLE-HIPHOP', 'Hip-hop Hustle', 'Hip-hop and R&B with a live MC.', 'Neon Jungle', 17, 899, 350),
        ('BASSLINE-DNB', 'Bassline DnB Night', 'Drum and bass from three resident DJs.', 'Bassline Club', 4, 1100, 300),
        ('BASSLINE-DUB', 'Dubstep Basement', 'Heavy bass in the basement room.', 'Bassline Club', 18, 999, 300),
        ('AFTERGLOW-RETRO', 'Retro Disco Night', 'Seventies, eighties and nineties floor-fillers.', 'Afterglow', 6, 799, 250),
        ('AFTERGLOW-LADIES', 'Afterglow Ladies Night', 'Chart hits and free entry before 10 pm for ladies.', 'Afterglow', 13, 599, 250),
        ('ECHO-DEEP', 'Deep House Sundowner', 'Deep house from sunset into the night.', 'Echo Chamber', 2, 899, 200),
        ('ECHO-DISCO', 'Disco Fever', 'Nu-disco and funk under the mirror ball.', 'Echo Chamber', 15, 999, 200),
        ('MILL-EDM', 'Midnight Mill EDM Blast', 'Big-room EDM with lasers and CO2 jets.', 'Midnight Mill', 7, 1299, 500),
        ('MILL-TRANCE', 'Trance State', 'Uplifting and psy trance till 2 am.', 'Midnight Mill', 20, 1199, 500),
        ('STROBE-TECHNO', 'Strobe Techno Session', 'Dark, driving techno in a pitch-black room.', 'Strobe House', 4, 1000, 300),
        ('STROBE-PROG', 'Progressive Saturdays', 'Melodic and progressive house all night.', 'Strobe House', 12, 1100, 300),
        ('GARAGE-BHANGRA', 'Bhangra Night', 'Punjabi beats and dhol live on the floor.', 'Groove Garage', 3, 699, 400),
        ('GARAGE-RNB', 'R&B Sundays', 'Slow jams and hip-hop classics.', 'Groove Garage', 9, 599, 400)
      ) AS s(code, name, description, venue, days, price, seats)
      JOIN venues v ON v.name = s.venue
      JOIN clubs c ON c.venue_id = v.id
      ON CONFLICT DO NOTHING;
    `,
  },
  {
    name: '017_reviews',
    sql: `
      -- Star ratings (1 to 5) with an optional comment, on an event or on a club. One per person each.
      CREATE TABLE reviews (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        event_id   uuid REFERENCES events (id) ON DELETE CASCADE,
        club_id    uuid REFERENCES clubs (venue_id) ON DELETE CASCADE,
        rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment    text NOT NULL DEFAULT '' CHECK (char_length(comment) <= 1000),
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK (num_nonnulls(event_id, club_id) = 1)
      );
      CREATE UNIQUE INDEX reviews_event_user_key ON reviews (event_id, user_id) WHERE event_id IS NOT NULL;
      CREATE UNIQUE INDEX reviews_club_user_key ON reviews (club_id, user_id) WHERE club_id IS NOT NULL;
    `,
  },
]
