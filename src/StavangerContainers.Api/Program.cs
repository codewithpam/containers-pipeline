using Microsoft.EntityFrameworkCore;
using StavangerContainers.Api.Data;

var builder = WebApplication.CreateBuilder(args);

var dbPath = Path.GetFullPath(
    Path.Combine(builder.Environment.ContentRootPath, "..", "..", "data", "containers.db"));

builder.Services.AddDbContext<ContainersDbContext>(options =>
    options.UseSqlite($"Data Source={dbPath}"));

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

app.UseCors();

// Resident map feed (filterable by fraction or fillStatus)
app.MapGet("/api/containers", async (
    ContainersDbContext db,
    string? fraction,
    string? status) =>
{
    var query = db.ContainersLatest.AsNoTracking().AsQueryable();

    if (!string.IsNullOrWhiteSpace(fraction))
        query = query.Where(x => x.Fraction == fraction);

    if (!string.IsNullOrWhiteSpace(status))
        query = query.Where(x => x.FillStatus == status);

    var items = await query
        .OrderBy(x => x.ContainerNumber)
        .Select(x => new
        {
            x.ContainerNumber,
            x.Fraction,
            x.Address,
            x.Latitude,
            x.Longitude,
            x.FillPercent,
            x.FillStatus,
            x.ReadingDate
        })
        .ToListAsync();

    return Results.Ok(items);
});

// Municipal triage queue (optionally exclude stale alerts)
app.MapGet("/api/alerts", async (
    ContainersDbContext db,
    bool includeStale = true) =>
{
    var query = db.ContainersLatest
        .AsNoTracking()
        .Where(x => x.LidAlertFlag == 1);

    if (!includeStale)
        query = query.Where(x => x.FillStatus != "stale_offline");

    var alerts = await query
        .OrderByDescending(x => x.TemperatureRaw)
        .ThenByDescending(x => x.FillPercent)
        .ToListAsync();

    return Results.Ok(alerts);
});

// History for a single container
app.MapGet("/api/containers/{containerNumber}/history", async (
    ContainersDbContext db,
    string containerNumber) =>
{
    var history = await db.ContainerSnapshots
        .AsNoTracking()
        .Where(x => x.ContainerNumber == containerNumber)
        .OrderByDescending(x => x.IngestedAtUtc)
        .ToListAsync();

    return history.Count == 0 ? Results.NotFound() : Results.Ok(history);
});

app.Run();