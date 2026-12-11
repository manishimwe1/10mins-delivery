"use client";

import FleetMap, { type FleetRider } from "@/components/admin/fleet-map";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useNow, timeAgo } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  Bike,
  Camera,
  Car,
  Check,
  Crosshair,
  ExternalLink,
  FileText,
  Footprints,
  MapPin,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Signal,
  UserCheck,
  UserX,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  LiveDot,
  money,
  PageHeader,
  shortId,
  StatCard,
  StatusPill,
  TableSkeleton,
  titleCase,
} from "../_components/admin-ui";

const VEHICLE_ICON = {
  bicycle: Bike,
  motorcycle: Bike,
  car: Car,
  walking: Footprints,
} as const;

export default function FleetPage() {
  // Ticks every 5s: presence freshness is the whole point of this screen, so
  // it re-evaluates faster here than elsewhere in the panel.
  const now = useNow(5_000);

  const fleet = useQuery(api.admin.fleet, { now });
  const applications = useQuery(api.admin.courierApplications);
  const setUserActive = useMutation(api.users.setUserActive);
  const approveCourier = useMutation(api.couriers.approve);
  const generateOfficePhotoUploadUrl = useMutation(api.couriers.generateOfficePhotoUploadUrl);

  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("map");
  const choseInitialTab = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [photoApproval, setPhotoApproval] = useState<{
    id: Id<"courier_profiles">;
    name: string;
  } | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [approvalStep, setApprovalStep] = useState<"idle" | "uploading" | "approving">("idle");
  const [capturedPhoto, setCapturedPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [approving, setApproving] = useState(false);

  const riders = useMemo(() => fleet ?? [], [fleet]);
  const loading = fleet === undefined;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return riders;
    return riders.filter((rider) =>
      [rider.name, rider.phone, rider.operatingDistrict, rider.vehicleType]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle))
    );
  }, [riders, search]);

  const stats = useMemo(() => {
    return {
      total: riders.length,
      live: riders.filter((r) => r.presence === "live").length,
      idle: riders.filter((r) => r.presence === "idle").length,
      onJob: riders.filter((r) => r.currentOrder !== null).length,
      pendingApplications: (applications ?? []).filter((a) => a.verificationStatus === "pending")
        .length,
    };
  }, [riders, applications]);

  // Put an actionable approval queue in front of the admin on first arrival.
  // Once they choose another tab we never pull them away from it.
  useEffect(() => {
    if (applications === undefined || choseInitialTab.current) return;
    choseInitialTab.current = true;
    if (applications.some((application) => application.verificationStatus === "pending")) {
      setActiveTab("applications");
    }
  }, [applications]);

  useEffect(() => {
    if (!photoApproval || capturedPhoto) return;
    let cancelled = false;

    const startCamera = async () => {
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setCameraError("Camera access failed. Allow camera permission and make sure a webcam is connected.");
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [photoApproval, capturedPhoto]);

  useEffect(() => () => {
    if (capturedPhoto) URL.revokeObjectURL(capturedPhoto.url);
  }, [capturedPhoto]);

  const mapRiders: FleetRider[] = useMemo(
    () =>
      filtered.map((rider) => ({
        _id: rider._id,
        name: rider.name,
        presence: rider.presence,
        vehicleType: rider.vehicleType,
        location: rider.location,
        activeDeliveries: rider.activeDeliveries,
        currentOrder: rider.currentOrder
          ? {
              destination: rider.currentOrder.destination,
              destinationLabel: rider.currentOrder.destinationLabel,
            }
          : null,
      })),
    [filtered]
  );

  const toggleAvailability = async (
    riderId: Id<"users">,
    isActive: boolean
  ) => {
    try {
      await setUserActive({ userId: riderId, isActive });
      toast.success(isActive ? "Rider set available" : "Rider set offline");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update rider"
      );
    }
  };

  const decideApplication = async (
    courierProfileId: Id<"courier_profiles">,
    approved: boolean
  ) => {
    try {
      await approveCourier({ courierProfileId, approved });
      toast.success(approved ? "Courier approved" : "Application rejected");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update application"
      );
    }
  };

  const closePhotoApproval = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    if (capturedPhoto) URL.revokeObjectURL(capturedPhoto.url);
    setCapturedPhoto(null);
    setCameraError(null);
    setApprovalError(null);
    setApprovalStep("idle");
    setPhotoApproval(null);
  };

  const captureRiderPhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError("The camera is still starting. Wait a moment and try again.");
      return;
    }
    const maxWidth = 960;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError("Could not capture the photo. Please try again.");
        return;
      }
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      setCapturedPhoto({ blob, url: URL.createObjectURL(blob) });
      setCameraError(null);
    }, "image/jpeg", 0.9);
  };

  const retakeRiderPhoto = () => {
    if (capturedPhoto) URL.revokeObjectURL(capturedPhoto.url);
    setApprovalError(null);
    setApprovalStep("idle");
    setCapturedPhoto(null);
  };

  const approveWithPhoto = async () => {
    if (!photoApproval || !capturedPhoto) return;
    setApproving(true);
    setApprovalError(null);
    setApprovalStep("uploading");
    try {
      const uploadUrl = await generateOfficePhotoUploadUrl({});
      const uploadController = new AbortController();
      const uploadTimeout = window.setTimeout(() => uploadController.abort(), 30_000);
      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": capturedPhoto.blob.type },
        body: capturedPhoto.blob,
        signal: uploadController.signal,
      });
      window.clearTimeout(uploadTimeout);
      if (!response.ok) {
        const details = await response.text();
        throw new Error(details || `Photo upload failed (${response.status})`);
      }
      const uploadResult = (await response.json()) as { storageId?: Id<"_storage"> };
      if (!uploadResult.storageId) throw new Error("Photo upload completed without a storage ID");
      setApprovalStep("approving");
      await approveCourier({
        courierProfileId: photoApproval.id,
        approved: true,
        officePhotoStorageId: uploadResult.storageId,
      });
      toast.success(`${photoApproval.name} approved with an in-office photo`);
      closePhotoApproval();
    } catch (error) {
      const message = error instanceof DOMException && error.name === "AbortError"
        ? "The photo upload timed out. Check your connection and try again."
        : error instanceof Error
          ? error.message
          : "Failed to approve rider";
      setApprovalError(message);
      setApprovalStep("idle");
      toast.error(message);
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live fleet"
        description="Every rider in the system, where they are right now, and what they are carrying."
        actions={
          selectedRiderId ? (
            <Button variant="outline" size="sm" onClick={() => setSelectedRiderId(null)}>
              <X className="mr-2 h-4 w-4" />
              Clear selection
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Riders" value={stats.total} icon={UserCheck} loading={loading} />
        <StatCard
          label="Live now"
          value={stats.live}
          hint="Reported in the last 90s"
          icon={Signal}
          tone="positive"
          loading={loading}
        />
        <StatCard
          label="Idle"
          value={stats.idle}
          hint="Last ping under 15m"
          icon={Crosshair}
          tone="warning"
          loading={loading}
        />
        <StatCard
          label="On a delivery"
          value={stats.onJob}
          icon={Package}
          tone="info"
          loading={loading}
        />
        <StatCard
          label="Applications"
          value={stats.pendingApplications}
          hint="Awaiting approval"
          icon={UserX}
          tone={stats.pendingApplications > 0 ? "warning" : "default"}
          loading={applications === undefined}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="map">Live map</TabsTrigger>
            <TabsTrigger value="roster">Roster</TabsTrigger>
            <TabsTrigger value="applications">
              Applications
              {stats.pendingApplications > 0 && (
                <span className="ml-2 rounded-full bg-amber-500/15 px-1.5 text-xs text-amber-600 dark:text-amber-400">
                  {stats.pendingApplications}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search rider, district, vehicle"
              className="pl-8"
            />
          </div>
        </div>

        {/* ---------------------------------------------------------- MAP */}
        <TabsContent value="map" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <FleetMap
              riders={mapRiders}
              selectedRiderId={selectedRiderId}
              onSelectRider={setSelectedRiderId}
              className="h-[380px] w-full lg:h-[560px]"
            />

            <Card className="flex h-[380px] flex-col lg:h-[560px]">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <LiveDot />
                  Riders
                  <span className="ml-auto text-sm font-normal text-muted-foreground">
                    {filtered.length}
                  </span>
                </CardTitle>
                <CardDescription>
                  Click a rider to follow them on the map.
                </CardDescription>
              </CardHeader>
              <CardContent className="min-h-0 flex-1 p-0">
                <ScrollArea className="h-full px-4 pb-4">
                  {loading && <TableSkeleton rows={6} cols={1} />}

                  {!loading && filtered.length === 0 && (
                    <EmptyState
                      icon={Bike}
                      title="No riders match"
                      description="Approve a courier application or clear the search filter."
                    />
                  )}

                  <div className="space-y-2">
                    {filtered.map((rider) => {
                      const Icon =
                        VEHICLE_ICON[
                          (rider.vehicleType ??
                            "motorcycle") as keyof typeof VEHICLE_ICON
                        ] ?? Bike;
                      const selected = rider._id === selectedRiderId;
                      return (
                        <button
                          key={rider._id}
                          type="button"
                          onClick={() =>
                            setSelectedRiderId(selected ? null : rider._id)
                          }
                          className={cn(
                            "w-full rounded-lg border p-3 text-left transition-colors",
                            selected
                              ? "border-primary bg-primary/5"
                              : "hover:bg-muted/50",
                            !rider.location && "opacity-70"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarImage src={rider.pictureUrl} alt={rider.name} />
                              <AvatarFallback>
                                {rider.name.slice(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="truncate text-sm font-medium">
                                  {rider.name}
                                </p>
                                <StatusPill
                                  status={rider.presence}
                                  className="ml-auto shrink-0 text-[10px]"
                                />
                              </div>

                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Icon className="h-3 w-3" />
                                {rider.vehicleType
                                  ? titleCase(rider.vehicleType)
                                  : "Vehicle unknown"}
                                {rider.operatingDistrict && (
                                  <>· {rider.operatingDistrict}</>
                                )}
                              </p>

                              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                                <MapPin className="h-3 w-3" />
                                {rider.location
                                  ? `Updated ${timeAgo(rider.locationUpdatedAt, now)}`
                                  : "No location reported"}
                              </p>

                              {rider.currentOrder && (
                                <p className="mt-1.5 truncate rounded bg-muted/70 px-2 py-1 text-xs">
                                  <span className="font-medium">
                                    {shortId(rider.currentOrder._id)}
                                  </span>{" "}
                                  → {rider.currentOrder.destinationLabel}
                                </p>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ------------------------------------------------------- ROSTER */}
        <TabsContent value="roster">
          <Card>
            <CardHeader>
              <CardTitle>Rider roster</CardTitle>
              <CardDescription>
                Approved delivery partners, their workload and payout details.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <TableSkeleton rows={5} cols={7} />
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={Bike}
                  title="No delivery partners yet"
                  description="Approved courier applications appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rider</TableHead>
                        <TableHead>Vehicle</TableHead>
                        <TableHead>Presence</TableHead>
                        <TableHead className="text-right">Active</TableHead>
                        <TableHead className="text-right">Delivered</TableHead>
                        <TableHead className="text-right">Value</TableHead>
                        <TableHead className="text-right">Rate/km</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((rider) => (
                        <TableRow key={rider._id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-8 w-8">
                                <AvatarImage src={rider.pictureUrl} alt={rider.name} />
                                <AvatarFallback>
                                  {rider.name.slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="truncate font-medium">{rider.name}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {rider.phone ?? rider.email}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            {rider.vehicleType ? titleCase(rider.vehicleType) : "—"}
                            <span className="block text-xs text-muted-foreground">
                              {rider.operatingDistrict ?? "No district"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <StatusPill status={rider.presence} />
                              <span className="text-xs text-muted-foreground">
                                {timeAgo(rider.locationUpdatedAt, now)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {rider.activeDeliveries}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {rider.totalDeliveries}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(rider.totalDeliveredValue)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {rider.ratePerKmRwf ? money(rider.ratePerKmRwf) : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              {rider.location && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  title="Show on map"
                                  onClick={() => setSelectedRiderId(rider._id)}
                                >
                                  <MapPin className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                title={
                                  rider.isActive ? "Set offline" : "Set available"
                                }
                                onClick={() =>
                                  toggleAvailability(rider._id, !rider.isActive)
                                }
                              >
                                {rider.isActive ? (
                                  <UserX className="h-4 w-4" />
                                ) : (
                                  <UserCheck className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------- APPLICATIONS */}
        <TabsContent value="applications">
          <Card>
            <CardHeader>
              <CardTitle>Courier applications</CardTitle>
              <CardDescription>
                Approving a courier promotes their account to delivery partner
                and lets them go online.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {applications === undefined ? (
                <TableSkeleton rows={4} cols={5} />
              ) : applications.length === 0 ? (
                <EmptyState
                  icon={UserCheck}
                  title="No applications"
                  description="Riders who apply from the storefront land here for approval."
                />
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Applicant</TableHead>
                        <TableHead>Vehicle</TableHead>
                        <TableHead>District</TableHead>
                        <TableHead>MoMo</TableHead>
                        <TableHead>Verification</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Decision</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {applications.map((application) => (
                        <TableRow key={application._id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="h-8 w-8">
                                <AvatarImage
                                  src={application.officePhotoUrl ?? application.pictureUrl}
                                  alt={application.name}
                                />
                                <AvatarFallback>
                                  {application.name.slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="truncate font-medium">
                                  {application.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {application.email}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            {titleCase(application.vehicleType)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {application.operatingDistrict}
                          </TableCell>
                          <TableCell className="text-sm">
                            <span className="flex items-center gap-1.5">
                              <Phone className="h-3 w-3 text-muted-foreground" />
                              {application.momoPhone}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1.5">
                              {application.identityDocumentUrl ? (
                                <Button asChild size="sm" variant="outline" className="h-8">
                                  <a href={application.identityDocumentUrl} target="_blank" rel="noreferrer"><FileText className="mr-1.5 h-3.5 w-3.5" />ID<ExternalLink className="ml-1.5 h-3 w-3" /></a>
                                </Button>
                              ) : <span className="text-xs text-destructive">ID missing</span>}
                              {(application.vehicleType === "motorcycle" || application.vehicleType === "car") && (
                                application.licenseDocumentUrl ? (
                                  <Button asChild size="sm" variant="outline" className="h-8">
                                    <a href={application.licenseDocumentUrl} target="_blank" rel="noreferrer"><FileText className="mr-1.5 h-3.5 w-3.5" />Licence<ExternalLink className="ml-1.5 h-3 w-3" /></a>
                                  </Button>
                                ) : <span className="text-xs text-destructive">Licence missing</span>
                              )}
                              {application.officePhotoUrl && (
                                <Button asChild size="sm" variant="outline" className="h-8">
                                  <a href={application.officePhotoUrl} target="_blank" rel="noreferrer"><Camera className="mr-1.5 h-3.5 w-3.5" />Office photo<ExternalLink className="ml-1.5 h-3 w-3" /></a>
                                </Button>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <StatusPill
                              status={application.verificationStatus}
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              {!application.approved ? (
                                <>
                                  <Button size="sm" variant="outline" onClick={() => decideApplication(application._id, false)} disabled={application.verificationStatus === "rejected"}>
                                    <X className="mr-1.5 h-4 w-4" />Reject
                                  </Button>
                                  <Button
                                    size="sm"
                                    disabled={!application.hasIdentityDocument || ((application.vehicleType === "motorcycle" || application.vehicleType === "car") && !application.hasLicenseDocument)}
                                    onClick={() => setPhotoApproval({ id: application._id, name: application.name })}
                                  >
                                    <Check className="mr-1.5 h-4 w-4" />Approve
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    decideApplication(application._id, false)
                                  }
                                >
                                  <X className="mr-1.5 h-4 w-4" />
                                  Revoke
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={photoApproval !== null} onOpenChange={(open) => { if (!open && !approving) closePhotoApproval(); }}>
        <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto p-0 sm:max-w-xl" showCloseButton={!approving}>
          <div className="border-b bg-emerald-50 px-6 py-5 dark:bg-emerald-950/30">
            <DialogHeader>
              <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <DialogTitle>Verify rider in person</DialogTitle>
              <DialogDescription>
                Take a current photo of <span className="font-semibold text-foreground">{photoApproval?.name}</span> while they are physically present. Approval stays locked until the photo is captured and saved.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-4 px-6 pb-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-950 shadow-inner">
              {capturedPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={capturedPhoto.url} alt={`Current office capture of ${photoApproval?.name ?? "rider"}`} className="h-full w-full object-cover" />
              ) : (
                <video ref={videoRef} muted playsInline className="h-full w-full -scale-x-100 object-cover" />
              )}
              <div className="pointer-events-none absolute inset-5 rounded-[45%] border-2 border-dashed border-white/70" aria-hidden="true" />
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
                Centre the rider&apos;s face and shoulders
              </span>
            </div>

            {cameraError && (
              <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{cameraError}</p>
            )}
            {approvalError && (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
                <p className="font-semibold text-destructive">Approval failed</p>
                <p className="mt-1 break-words text-sm text-destructive/90">{approvalError}</p>
                <p className="mt-2 text-xs text-muted-foreground">The rider was not approved. You can safely try again or retake the photo.</p>
              </div>
            )}
            <p className="text-xs leading-5 text-muted-foreground">
              This photo is retained as the rider&apos;s office verification record and can later be used for facial matching. Only capture it with the rider&apos;s knowledge.
            </p>
          </div>

          <DialogFooter className="border-t bg-muted/30 px-6 py-4">
            <Button variant="outline" onClick={closePhotoApproval} disabled={approving}>Cancel</Button>
            {capturedPhoto ? (
              <>
                <Button variant="outline" onClick={retakeRiderPhoto} disabled={approving}>
                  <RotateCcw className="mr-2 h-4 w-4" />Retake
                </Button>
                <Button onClick={approveWithPhoto} disabled={approving}>
                  <Check className="mr-2 h-4 w-4" />
                  {approvalStep === "uploading" ? "Uploading photo…" : approvalStep === "approving" ? "Approving rider…" : "Save photo & approve"}
                </Button>
              </>
            ) : (
              <Button onClick={captureRiderPhoto} disabled={Boolean(cameraError)}>
                <Camera className="mr-2 h-4 w-4" />Take photo
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
