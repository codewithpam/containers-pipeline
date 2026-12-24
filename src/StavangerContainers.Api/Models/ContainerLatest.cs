namespace StavangerContainers.Api.Models;

public sealed class ContainerLatest
{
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
    public string SnapshotBatchId { get; set; } = string.Empty;
    public string IngestedAtUtc { get; set; } = string.Empty;
    public double? FillPercent { get; set; }
    public string FillStatus { get; set; } = "unknown";
    public int LidAlertFlag { get; set; }
    public string? LidAlertReason { get; set; }
    public string RuleVersion { get; set; } = "v0-uncalibrated";
}