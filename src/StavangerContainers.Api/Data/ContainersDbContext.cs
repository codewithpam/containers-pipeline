using Microsoft.EntityFrameworkCore;
using StavangerContainers.Api.Models;

namespace StavangerContainers.Api.Data;

public sealed class ContainersDbContext(DbContextOptions<ContainersDbContext> options) : DbContext(options)
{
    public DbSet<ContainerLatest> ContainersLatest => Set<ContainerLatest>();
    public DbSet<ContainerSnapshot> ContainerSnapshots => Set<ContainerSnapshot>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ContainerLatest>(e =>
        {
            e.ToTable("containers_latest");
            e.HasKey(x => x.ContainerNumber);
            e.Property(x => x.ContainerNumber).HasColumnName("container_number");
            e.Property(x => x.Fraction).HasColumnName("fraction");
            e.Property(x => x.Address).HasColumnName("address");
            e.Property(x => x.Latitude).HasColumnName("latitude");
            e.Property(x => x.Longitude).HasColumnName("longitude");
            e.Property(x => x.CounterRaw).HasColumnName("counter_raw");
            e.Property(x => x.FillheightRaw).HasColumnName("fillheight_raw");
            e.Property(x => x.TemperatureRaw).HasColumnName("temperature_raw");
            e.Property(x => x.SourceDateRaw).HasColumnName("source_date_raw");
            e.Property(x => x.ReadingDate).HasColumnName("reading_date");
            e.Property(x => x.SnapshotBatchId).HasColumnName("snapshot_batch_id");
            e.Property(x => x.IngestedAtUtc).HasColumnName("ingested_at_utc");
            e.Property(x => x.FillPercent).HasColumnName("fill_percent");
            e.Property(x => x.FillStatus).HasColumnName("fill_status");
            e.Property(x => x.LidAlertFlag).HasColumnName("lid_alert_flag");
            e.Property(x => x.LidAlertReason).HasColumnName("lid_alert_reason");
            e.Property(x => x.RuleVersion).HasColumnName("rule_version");
        });

        modelBuilder.Entity<ContainerSnapshot>(e =>
        {
            e.ToTable("container_snapshots");
            e.HasKey(x => new { x.SnapshotBatchId, x.ContainerNumber });
            e.Property(x => x.SnapshotBatchId).HasColumnName("snapshot_batch_id");
            e.Property(x => x.ContainerNumber).HasColumnName("container_number");
            e.Property(x => x.Fraction).HasColumnName("fraction");
            e.Property(x => x.Address).HasColumnName("address");
            e.Property(x => x.Latitude).HasColumnName("latitude");
            e.Property(x => x.Longitude).HasColumnName("longitude");
            e.Property(x => x.CounterRaw).HasColumnName("counter_raw");
            e.Property(x => x.FillheightRaw).HasColumnName("fillheight_raw");
            e.Property(x => x.TemperatureRaw).HasColumnName("temperature_raw");
            e.Property(x => x.SourceDateRaw).HasColumnName("source_date_raw");
            e.Property(x => x.ReadingDate).HasColumnName("reading_date");
            e.Property(x => x.IngestedAtUtc).HasColumnName("ingested_at_utc");
        });
    }
}