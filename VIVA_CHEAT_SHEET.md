# Viva Cheat Sheet — Arena Control

Short answers for the DBMS project presentation.


**Q: Why did you normalize the database?**  
A: To reduce duplicate data and update anomalies. Games, venues, sponsors, players, and teams are stored once and referenced by keys. Relationship-specific data is stored in junction tables.

**Q: What makes the design 3NF?**  
A: Every non-key attribute describes its table's key. Tournament rows store game and venue IDs rather than copying game/venue descriptions; those descriptions stay in their own tables.

**Q: Why are `Team_Members`, `Tournament_Teams`, and `Tournament_Sponsors` separate tables?**  
A: They resolve many-to-many relationships. They also store attributes that belong to the relationship, such as join dates, registration seeds, and sponsorship amounts.

**Q: Why do you have both `Match_Teams` and `Match_Results`?**  
A: A scheduled match needs participants before it has a result. `Match_Teams` records the fixture participants; `Match_Results` records each participant's score and winner flag once played.

**Q: When do you use a JOIN?**  
A: When an output needs related rows, such as showing a team with its game name, a tournament with venue information, or match scores with team names.

**Q: What is the difference between WHERE and HAVING?**  
A: `WHERE` filters input rows before grouping. `HAVING` filters grouped results, such as teams whose active roster count is at least four.

**Q: Why use a view?**  
A: A view gives the app and demo queries a reusable named result with consistent logic. The standings view calculates wins, scores, and rank from completed results.

**Q: What does `sp_register_team` validate?**  
A: It checks that tournament and team exist, the tournament is in registration status, the team's game matches the tournament's game, and then inserts the registration. The composite key prevents duplicate registration.

**Q: What does the points trigger do?**  
A: After a winning `Match_Results` row is inserted, it adds three points to that team. InnoDB makes that update part of the calling transaction.

**Q: How does the active-roster trigger work?**  
A: Before an active membership is inserted or updated, it checks for another active membership for the same player on a different team and signals an error if one exists.

**Q: Why record deletes in an audit table?**  
A: To preserve a timestamped record of which entity was deleted and its old values as JSON. The API sets a connection-scoped user ID so the trigger can include the actor.

**Q: Why use a transaction for result and prize recording?**  
A: They represent one business operation. If any result or prize insert fails, rollback removes the results and trigger-updated points too, preventing partial completion.

**Q: Why use indexes and EXPLAIN?**  
A: Indexes can reduce row scans for common filters and ordering. `EXPLAIN` shows the plan MySQL expects; the project compares index use with an ignored-index plan for the same query.

**Q: How is SQL injection prevented in the API?**  
A: User-provided values are bound as parameters. Dynamic table and column names are selected from fixed allowlists rather than accepted from request text.

**Q: How are admin and viewer permissions enforced?**  
A: Login issues a signed JWT containing the role. Middleware verifies the token, and admin-only middleware protects write and competition-operation routes. The frontend also hides write controls for viewers, but API checks are the security boundary.
