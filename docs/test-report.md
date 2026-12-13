# Test report

Backend test suite, run on 14 December 2026 with `npm run test:coverage` (Jest 30, PostgreSQL 17, Node 24).

```text
Test Suites: 39 passed, 39 total
Tests:       411 passed, 411 total
Time:        52.47 s
```

## Coverage summary

```text
Statements   : 93.74% ( 1934/2063 )
Branches     : 82.66% ( 696/842 )
Functions    : 95.22% ( 499/524 )
Lines        : 96.84% ( 1687/1742 )
```

## Coverage by file

```text
-----------------------------------|---------|----------|---------|---------|--------------------------
File                               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s        
-----------------------------------|---------|----------|---------|---------|--------------------------
All files                          |   93.74 |    82.66 |   95.22 |   96.84 |                          
 src                               |   95.83 |    84.78 |   61.53 |   96.49 |                          
  app.ts                           |    98.5 |    93.75 |   83.33 |     100 | 93-94                    
  container.ts                     |   92.45 |    64.28 |   42.85 |   92.45 | 102-105                  
 src/config                        |   98.11 |     91.8 |     100 |     100 |                          
  env.ts                           |   98.11 |     91.8 |     100 |     100 | 118,141,143-149          
 src/db                            |      78 |       40 |      50 |   81.39 |                          
  ensureDatabase.ts                |   76.92 |    16.66 |      50 |   81.81 | 15-16                    
  migrate.ts                       |   88.46 |      100 |   66.66 |    91.3 | 34-35                    
  migrations.ts                    |     100 |      100 |     100 |     100 |                          
  pool.ts                          |   44.44 |        0 |   33.33 |      50 | 9-24                     
 src/modules/assistant             |   84.37 |    77.38 |   72.22 |    90.4 |                          
  assistantRoutes.ts               |     100 |      100 |     100 |     100 |                          
  assistantService.ts              |   82.99 |    77.38 |   70.58 |   89.28 | 98,153,163,194,200-240   
 src/modules/auth                  |   96.34 |    89.14 |   98.85 |   98.48 |                          
  adminList.ts                     |     100 |      100 |     100 |     100 |                          
  authRoutes.ts                    |     100 |      100 |     100 |     100 |                          
  authSchemas.ts                   |     100 |      100 |     100 |     100 |                          
  authService.ts                   |    90.8 |    88.37 |     100 |   95.65 | 156-158                  
  captchaVerifier.ts               |     100 |      100 |     100 |     100 |                          
  emailSender.ts                   |      80 |        0 |      80 |      80 | 49-50                    
  googleSignIn.ts                  |     100 |       90 |     100 |     100 | 50                       
  passkeyRoutes.ts                 |     100 |      100 |     100 |     100 |                          
  passkeyService.ts                |   97.18 |    85.29 |     100 |     100 | 127-135,185,206-213      
  passwordHasher.ts                |     100 |    88.88 |     100 |     100 | 17                       
  requireAuth.ts                   |     100 |      100 |     100 |     100 |                          
  sessionCookie.ts                 |      96 |      100 |     100 |     100 |                          
  tokenService.ts                  |   94.11 |     87.5 |     100 |     100 | 61                       
 src/modules/auth/postgres         |   96.05 |     92.3 |     100 |   96.92 |                          
  pgLoginFailureRepository.ts      |   88.88 |      100 |     100 |     100 |                          
  pgOneTimeTokenRepository.ts      |     100 |      100 |     100 |     100 |                          
  pgPasskeyRepository.ts           |   95.45 |    83.33 |     100 |   94.73 | 63                       
  pgUserRepository.ts              |      96 |    91.66 |     100 |   95.45 | 60                       
  pgWebAuthnChallengeRepository.ts |     100 |      100 |     100 |     100 |                          
  postgresHelpers.ts               |     100 |      100 |     100 |     100 |                          
 src/modules/bookings              |   91.66 |    86.46 |     100 |   96.01 |                          
  bookingRoutes.ts                 |     100 |      100 |     100 |     100 |                          
  bookingService.ts                |   90.97 |    88.09 |     100 |   94.59 | 106-107,131-132,188,209  
  pgBookingRepository.ts           |   90.12 |    83.67 |     100 |   96.87 | 189-190                  
 src/modules/clubs                 |     100 |    66.66 |     100 |     100 |                          
  clubRoutes.ts                    |     100 |      100 |     100 |     100 |                          
  clubService.ts                   |     100 |        0 |     100 |     100 | 33                       
  pgClubRepository.ts              |     100 |      100 |     100 |     100 |                          
 src/modules/events                |   95.39 |    81.57 |    98.7 |   97.84 |                          
  eventRoutes.ts                   |     100 |      100 |     100 |     100 |                          
  eventSchemas.ts                  |     100 |       60 |     100 |     100 | 8-20                     
  eventService.ts                  |   92.85 |    77.77 |     100 |   98.18 | 116                      
  eventTypes.ts                    |     100 |      100 |     100 |     100 |                          
  pgEventRepository.ts             |   93.75 |     92.3 |   96.15 |   94.54 | 67,159-160               
  pgVenueRepository.ts             |   94.44 |    77.77 |     100 |     100 | 21,29                    
 src/modules/insights              |   98.46 |       90 |     100 |   98.14 |                          
  insightsRoutes.ts                |     100 |      100 |     100 |     100 |                          
  insightsService.ts               |   97.67 |     87.5 |     100 |   97.14 | 21                       
 src/modules/notifications         |   90.69 |     62.5 |     100 |   97.29 |                          
  notificationRoutes.ts            |     100 |      100 |     100 |     100 |                          
  notifier.ts                      |     100 |      100 |     100 |     100 |                          
  pgNotificationRepository.ts      |      80 |       50 |     100 |   94.11 | 34                       
 src/modules/payments              |   72.22 |    55.17 |    62.5 |      80 |                          
  paymentGateway.ts                |     100 |      100 |     100 |     100 |                          
  stripePaymentGateway.ts          |   70.58 |    55.17 |    62.5 |   79.31 | 20,40-47                 
 src/modules/settings              |   95.77 |    81.81 |     100 |     100 |                          
  settingsRoutes.ts                |     100 |      100 |     100 |     100 |                          
  settingsService.ts               |   93.18 |    81.81 |     100 |     100 | 52,76,82,103             
 src/modules/splits                |    93.2 |    77.63 |     100 |   99.22 |                          
  pgSplitRepository.ts             |   89.33 |    72.22 |     100 |   98.24 | 79                       
  splitRoutes.ts                   |     100 |      100 |     100 |     100 |                          
  splitService.ts                  |   95.31 |     82.5 |     100 |     100 | 38,77-82,100,107,117-129 
 src/shared                        |     100 |    33.33 |     100 |     100 |                          
  errors.ts                        |     100 |    33.33 |     100 |     100 | 56-104                   
 src/shared/http                   |   94.11 |    82.35 |     100 |   93.33 |                          
  errorHandler.ts                  |    87.5 |    66.66 |     100 |   85.71 | 27-28                    
  rejectCrossSiteWrites.ts         |     100 |      100 |     100 |     100 |                          
  validate.ts                      |     100 |    83.33 |     100 |     100 | 6                        
 tests/support                     |    96.8 |     84.4 |    98.5 |   99.53 |                          
  authServiceHarness.ts            |   96.29 |      100 |     100 |     100 |                          
  eventFixtures.ts                 |      95 |       80 |     100 |     100 | 28                       
  fakePaymentGateway.ts            |      95 |       80 |     100 |     100 | 34-39                    
  inMemoryAuthStores.ts            |    97.8 |    89.13 |     100 |     100 | 50-60,115,132            
  softwareAuthenticator.ts         |   95.91 |    80.64 |    90.9 |   97.72 | 113                      
  testApp.ts                       |   95.45 |    83.33 |     100 |     100 | 19-26                    
  testDatabase.ts                  |     100 |       50 |     100 |     100 | 17                       
-----------------------------------|---------|----------|---------|---------|--------------------------
```
