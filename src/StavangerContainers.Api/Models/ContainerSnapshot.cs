namespace StavangerContainers.Api.Models;

public sealed class ContainerSnapshot
{
    public string SnapshotBatchId { get; set; } = string.Empty;
    public string ContainerNumber { get; set; } = string.Empty;
    public string? Fraction { get; set; }
    public string? Address { get; set; }
    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public int? CounterRaw { get; set; }
    public double? FillheightRaw { get; set; }
    public double? TemperatureRaw { get; set; }
    public string? SourceDateRaw { get; set; }
    public string? ReadingDate { get; set; }
    public string IngestedAtUtc { get; set; } = string.Empty;
} 