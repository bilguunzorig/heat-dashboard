"use client";

import React, { useState } from "react";
import { Icon } from "@iconify/react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function UserProfile() {
  const [openModal, setOpenModal] = useState(false);
  const [modalType, setModalType] = useState<"personal" | "address">("personal");

  const [personal, setPersonal] = useState({
    firstName: "Bilguunzorig",
    lastName: "Yerooltegsh",
    email: "bilguunzorig@heat-dashboard.mn",
    phone: "+976 9911-2233",
    position: "IoT / Heat Telemetry Engineer",
    facebook: "https://facebook.com",
    twitter: "https://x.com",
    github: "https://github.com",
    dribbble: "https://dribbble.com",
  });

  const [address, setAddress] = useState({
    location: "Ulaanbaatar, Mongolia",
    state: "Khan-Uul District",
    pin: "17010",
    zip: "17011",
    taxNo: "MN-8849201",
  });

  const [tempPersonal, setTempPersonal] = useState(personal);
  const [tempAddress, setTempAddress] = useState(address);

  const socialLinks = [
    { icon: "ri:facebook-fill", href: personal.facebook },
    { icon: "ri:twitter-x-fill", href: personal.twitter },
    { icon: "ri:github-fill", href: personal.github },
    { icon: "ri:dribbble-line", href: personal.dribbble },
  ];

  const handleSave = () => {
    if (modalType === "personal") setPersonal(tempPersonal);
    else setAddress(tempAddress);
    setOpenModal(false);
  };

  return (
    <div className="space-y-6 p-6">
      <div className="rounded-xl border bg-card text-card-foreground shadow-sm overflow-hidden">
        <Card className="border-0 shadow-none p-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <img
              src="/assets/images/profile/user-1.jpg"
              alt="Profile"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src =
                  "https://api.dicebear.com/9.x/avataaars/svg?seed=Bilguunzorig";
              }}
              className="h-20 w-20 rounded-full object-cover border"
            />
            <div className="flex flex-wrap gap-4 justify-center sm:justify-between items-center w-full">
              <div className="flex flex-col sm:text-left text-center gap-1.5">
                <h5 className="text-xl font-semibold">
                  {personal.firstName} {personal.lastName}
                </h5>
                <div className="flex flex-wrap items-center gap-1 md:gap-3">
                  <p className="text-sm text-muted-foreground">{personal.position}</p>
                  <div className="hidden h-4 w-px bg-border xl:block" />
                  <p className="text-sm text-muted-foreground">{address.location}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {socialLinks.map((item, index) => (
                  <a
                    key={index}
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex h-11 w-11 items-center justify-center rounded-full border shadow-sm hover:bg-accent"
                  >
                    <Icon icon={item.icon} width="20" height="20" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-px bg-border border-t">
          <div className="space-y-6 bg-background md:p-6 p-4">
            <h5 className="text-lg font-semibold">Personal Information</h5>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">First Name</p>
                <p className="font-medium">{personal.firstName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Last Name</p>
                <p className="font-medium">{personal.lastName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="font-medium">{personal.email}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Phone</p>
                <p className="font-medium">{personal.phone}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Position</p>
                <p className="font-medium">{personal.position}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setTempPersonal(personal);
                  setModalType("personal");
                  setOpenModal(true);
                }}
                className="flex items-center gap-1.5"
              >
                <Icon icon="ic:outline-edit" width="18" height="18" /> Edit
              </Button>
            </div>
          </div>

          <div className="space-y-6 bg-background md:p-6 p-4">
            <h5 className="text-lg font-semibold">Address Details</h5>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Location</p>
                <p className="font-medium">{address.location}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Province / State</p>
                <p className="font-medium">{address.state}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">PIN Code</p>
                <p className="font-medium">{address.pin}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">ZIP</p>
                <p className="font-medium">{address.zip}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Federal Tax No.</p>
                <p className="font-medium">{address.taxNo}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setTempAddress(address);
                  setModalType("address");
                  setOpenModal(true);
                }}
                className="flex items-center gap-1.5"
              >
                <Icon icon="ic:outline-edit" width="18" height="18" /> Edit
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={openModal} onOpenChange={setOpenModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {modalType === "personal" ? "Edit Personal Information" : "Edit Address Details"}
            </DialogTitle>
          </DialogHeader>

          {modalType === "personal" ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {(["firstName", "lastName", "email", "phone", "position", "github"] as const).map((field) => (
                <div key={field} className="flex flex-col gap-2">
                  <Label htmlFor={field} className="capitalize">{field}</Label>
                  <Input
                    id={field}
                    value={tempPersonal[field]}
                    onChange={(e) => setTempPersonal({ ...tempPersonal, [field]: e.target.value })}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {(["location", "state", "pin", "zip", "taxNo"] as const).map((field) => (
                <div key={field} className="flex flex-col gap-2">
                  <Label htmlFor={field} className="capitalize">{field}</Label>
                  <Input
                    id={field}
                    value={tempAddress[field]}
                    onChange={(e) => setTempAddress({ ...tempAddress, [field]: e.target.value })}
                  />
                </div>
              ))}
            </div>
          )}

          <DialogFooter className="gap-2 mt-4">
            <Button onClick={handleSave}>Save Changes</Button>
            <Button variant="outline" onClick={() => setOpenModal(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
